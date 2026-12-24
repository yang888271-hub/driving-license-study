import { examCar } from '../core/examCar'
import { LICENSE } from '../../lib/exam'
import type { TestItem } from '../../lib/types'
import { inBay, offset, rng, signal, type Config, type Track } from '../core/track'
import type { Vehicle, ControlState } from '../core/vehicle'
import { recorder } from './events'

export const skillKinds = Object.fromEntries(
  'gear light signal_op wiper lane sudden slope turn accel cross park blinker engine time dq_belt dq_accident dq_order dq_start30 dq_skip dq_slope1m dq_redlight'
    .split(' ')
    .map((k) => ['skill_' + k, k === 'dq_order' ? '제외' : '자동']),
)
export const rollback = (m: number) => (m >= 1 ? 'dq_slope1m' : m >= 0.5 ? 'slope' : null)
const tasks = {
  gear: '클러치를 밟고 1단으로 변속하세요',
  light: '전조등 하향과 상향을 순서대로 켜세요',
  signal_op: '오른쪽 방향지시등을 켜세요',
  wiper: '와이퍼를 켜세요',
}
export function skillJudge(track: Track, cfg: Config, items: TestItem[]) {
  const log = recorder(items),
    random = rng(cfg.seed)
  const { data, cross, stop, sections, posts } = track,
    bay = data.parking,
    [begin, end] = data.accel
  const car = examCar(cfg.license),
    manual = LICENSE[cfg.license].manual,
    part = sections[cfg.section],
    start = part?.start ?? 0
  const phase = random() * 40,
    surprise = data.surprises[Math.floor(random() * 4)]
  const pool = (Object.keys(tasks) as (keyof typeof tasks)[]).filter((k) => manual || k !== 'gear')
  const tests = Array.from(
    { length: 2 + Math.floor(random() * 2) },
    () => pool.splice(Math.floor(random() * pool.length), 1)[0],
  )
  let task = start > 0 ? tests.length : -1,
    deadline = 0,
    low = false,
    go = -1,
    moving = false,
    still = 0
  let waiting = 0,
    blocking = 0,
    timeTick = 0,
    emergency = 0,
    alarm = 0
  let hold = 0,
    anchor = 0,
    rollbackMax = 0,
    slopeTime = -1,
    slopeDone = start > stop[1]
  let parked = start > bay.center + 8,
    braked = false,
    parkTime = -1,
    parkTick = 0,
    shifted = false,
    peak = 0
  let oldGear: ControlState['gear'] = 'N',
    old = start,
    previousFront = start,
    oldD = 0
  const state = {
    s: start,
    d: 0,
    t: 0,
    section: Math.max(cfg.section, 0),
    hint: '안전띠를 매고 시동을 거세요',
    // 실전에서 보여 줄 시험관 지시. 조작 방법이나 정답은 넣지 않는다.
    order: '안전띠를 매고 시동을 거세요',
    notice: '',
    done: false,
    red: false,
    phase,
    events: log.events,
    coach: '',
  }
  let ticks = 0
  function judge(a: Vehicle, c: ControlState) {
    const pos = track.locate(a, state.s),
      s = pos.s,
      d = pos.d,
      t = ++ticks / 60
    const front = track.locate(offset(a, a.base + car.front, 0), s).s
    const v = Math.round(Math.abs(a.v) * 3600000) / 1000000,
      red = signal(t, phase, 40)
    const section = sections.findLastIndex((q) => q.start <= s)
    Object.assign(state, { s, d, t, red, section: Math.max(0, section), notice: '' })
    const emit = log.frame(t, a, s, state.section)
    function hit(id: string, value: string, limit: string, key?: string) {
      if (cfg.mode !== 'free') emit('skill_' + id, value, limit, key)
    }
    still = Math.abs(a.v) < 0.1 ? still + 1 : 0
    const stopped = still >= 12
    if (a.stalled) hit('engine', '시동 꺼짐', '시동 유지', 'stall')
    if (a.rpm >= 4000) hit('engine', Math.round(a.rpm) + ' RPM', '4000 RPM 미만', 'rev')
    if (task < 0 && a.rpm) {
      task = 0
      deadline = t + 10
    }
    if (task < 0) {
      state.hint = state.order = '안전띠를 매고 시동을 거세요'
      return
    }
    if (task < tests.length) {
      if (s > start + 0.5) hit('dq_skip', '기본 조작 전 출발', '지시 후 출발')
      const k = tests[task]
      state.hint = state.order = tasks[k]
      if (k === 'light' && c.headlight === 'low') low = true
      const ok = {
        gear: c.clutch >= 0.9 && c.gear === 1,
        light: low && c.headlight === 'high',
        signal_op: c.blinker === 'right',
        wiper: c.wiper,
      }[k]
      if (ok || t >= deadline) {
        if (!ok) hit(k, '시간 초과', '10초')
        task++
        deadline = t + 10
      }
      return
    }
    if (go < 0) {
      if (!a.rpm) return
      go = t
    }
    if (!c.seatbelt) hit('dq_belt', '미착용', '항상 착용')
    if (!moving && s > start + 0.25) {
      moving = true
      if (!start && c.blinker !== 'left') hit('blinker', '출발 신호 없음', '좌측')
    }
    if (!moving && t - go >= 30) hit('dq_start30', '30초 경과', '30초 이내 출발')
    const inPark = Math.abs(s - bay.center) < bay.entry + bay.width / 2
    const over = (n: number) => n.toFixed(2) + ' m'
    if (pos.error > 9 || s < start - 3 || Math.abs(s - old) > 3)
      hit('dq_skip', '진행 방향 이탈', '코스 순서 유지')
    let margin = Infinity
    for (const f of [0, a.base])
      for (const side of [-1, 1]) {
        const wheel = track.locate(offset(a, f, side * 0.81), s)
        if (Math.abs(wheel.s - bay.center) < bay.entry + bay.width / 2) {
          const edge = bay.aisle / 2
          const room =
            wheel.d <= edge
              ? Math.min(wheel.d + edge, wheel.d < -edge ? -1 : Infinity)
              : Math.min(bay.width / 2 - Math.abs(wheel.s - bay.center), edge + bay.length - wheel.d)
          margin = Math.min(margin, room - 0.06)
          if (!inBay(track, wheel.s, wheel.d + side * 0.06))
            hit('park', '바퀴 검지선 접촉', '선 안쪽', 'line')
        } else {
          margin = Math.min(margin, data.lane / 2 - data.line / 2 - Math.abs(wheel.d))
          if (Math.abs(wheel.d) >= data.lane / 2 - data.line / 2)
            hit('lane', over(Math.abs(wheel.d)), '차선 안쪽')
          if (
            wheel.d >= data.roadWidth / 2 - data.lane / 2 - data.curb ||
            wheel.d <= -data.roadWidth / 2 - data.lane / 2 + data.curb
          )
            hit('dq_accident', '연석 접촉', '연석 안쪽')
        }
      }
    // 차체(앞뒤 끝, 옆면)와 표지 기둥, 신호등 기둥, 고깔
    for (const post of posts) {
      const p = track.at(post.s, post.d),
        dx = p.x - a.x,
        dy = p.y - a.y
      if (dx * dx + dy * dy > 36) continue
      const x = dx * Math.cos(a.yaw) + dy * Math.sin(a.yaw),
        y = dy * Math.cos(a.yaw) - dx * Math.sin(a.yaw)
      if (x > -car.rear - post.r && x < a.base + car.front + post.r && Math.abs(y) < (car.width / 2) + post.r)
        hit('dq_accident', post.name + ' 충돌', '구조물과 간격 유지')
    }
    if (inPark) {
      for (const f of [-car.rear, a.base + car.front])
        for (const side of [-1, 1]) {
          const corner = track.locate(offset(a, f, side * (car.width / 2)), s)
          if (!inBay(track, corner.s, corner.d))
            state.notice = '차체가 선을 넘었습니다 · 바퀴 위치를 확인하세요'
        }
    }
    if (v > 20 && (s < begin || s > end)) hit('time', v.toFixed(1) + ' km/h', '20 km/h 이하', 'speed')
    if (front >= stop[0] && front <= stop[1] && stopped && !slopeDone) {
      if (slopeTime < 0) {
        slopeTime = t
        anchor = front
        hold = 11
      }
      hold++
    }
    if (slopeTime >= 0 && front < track.bottom) {
      rollbackMax = Math.max(rollbackMax, anchor - front)
      if (rollbackMax >= 0.5) hit('slope', over(rollbackMax), '0.50 m 미만')
      if (rollback(rollbackMax) === 'dq_slope1m' || t - slopeTime >= 30)
        hit(
          'dq_slope1m',
          over(rollbackMax) + ' / ' + (t - slopeTime).toFixed(1) + '초',
          '1 m 미만 · 30초 이내',
        )
      if (hold >= 180) slopeDone = true
      if (!stopped && !slopeDone && a.v > 0.1) {
        if (cfg.mode === 'practice') state.notice = '앱 기준 · 3초 정지하세요'
        else hit('dq_skip', (hold / 60).toFixed(1) + '초', '앱 기준 3초 정지')
        hold = 0
      }
    }
    if (front > stop[1] && !slopeDone) {
      if (cfg.mode === 'practice' && slopeTime >= 0) state.notice = '앱 기준 · 3초 미만 정지'
      else hit('dq_skip', '경사로 정지 미완료', '앱 기준 3초 정지')
      slopeDone = true
    }
    for (const q of track.turns) {
      const dir = q.k < 0 ? 'left' : 'right'
      if (old < q.start && s >= q.start && c.blinker !== dir)
        hit('turn', '회전 신호 누락', q.k < 0 ? '좌측' : '우측')
    }
    if (front >= cross - 9 && front <= cross && red && stopped) waiting++
    if ((front > cross && previousFront <= cross && red) || (front > cross && front < cross + 2 && stopped))
      hit('dq_redlight', red ? '적색 진입' : '정지선 침범', '정지선 전 정지')
    blocking = front >= cross - 5 && s < track.crossTurn.end && !red && stopped ? blocking + 1 : 0
    if (blocking >= 1200) hit('cross', '20초 이상 정지', '20초 미만')
    if (inPark && parkTime < 0) parkTime = t
    if (parkTime >= 0 && s <= bay.center + 7.5) {
      if (t - parkTime >= (parkTick + 1) * 120)
        hit('park', ++parkTick * 120 + '초', '120초 이내', 'park' + parkTick)
      if (d >= bay.aisle / 2 + bay.length - bay.confirm && Math.abs(s - bay.center) < bay.width / 2)
        parked = true
      if (parked && stopped && c.parkingBrake) braked = true
      if (parked && oldD >= 5 && d < 5 && !braked) hit('park', '주차브레이크 미작동', '정지 후 체결', 'brake')
    }
    if (s > bay.center + 7.5 && !parked) hit('dq_skip', '확인선 미접촉', '후진으로 확인선 접촉')
    if (s >= begin && s <= end) {
      peak = Math.max(peak, v)
      if ((c.gear === 2 || c.gear === 3) && typeof oldGear === 'number' && oldGear < c.gear) shifted = true
    }
    if (old <= end && s > end) {
      if (peak <= 20) hit('accel', peak.toFixed(1) + ' km/h', '20 km/h 초과')
      if (manual && !shifted) hit('dq_skip', '변속 누락', '앱 기준 2·3단 상향 변속')
      if (v >= 20 || (manual && Number(c.gear) > 1)) state.notice = manual ? '감속과 저단 변속을 확인하세요' : '감속을 확인하세요'
    }
    if (old < track.length && s >= track.length && c.blinker !== 'right')
      hit('blinker', '종료 신호 없음', '우측')
    const excess = t - waiting / 60 - track.limit
    if (excess >= (timeTick + 1) * 5)
      hit('time', Math.floor(excess) + '초 초과', '5초마다', 'time' + ++timeTick)
    const turn = track.turns.find((q) => s < q.end)
    const onSlope = !slopeDone && front >= data.slope.start - 14 && front <= stop[1]
    const radius = a.base / Math.tan((35 * Math.PI) / 180)
    const bayYaw = track.at(bay.center).yaw - Math.PI / 2
    const align = Math.abs(Math.atan2(Math.sin(a.yaw - bayYaw), Math.cos(a.yaw - bayYaw)))
    const clearCm = Math.max(0, Math.round(margin * 100))
    state.coach =
      cfg.mode === 'exam'
        ? ''
        : onSlope || (slopeTime >= 0 && front < track.bottom && !slopeDone)
          ? front < stop[0]
            ? `경사로 코칭 · 정지선까지 ${(stop[0] - front).toFixed(1)}m · 오르막에서 천천히 제동하세요`
            : !slopeDone
              ? `경사로 코칭 · 3초 정지 ${(Math.min(180, hold) / 60).toFixed(1)}/3.0초 · 밀림 ${(rollbackMax * 100).toFixed(0)}cm (허용 50cm)`
              : `경사로 코칭 · ${manual ? '반클러치(35~65%)를 유지하며 출발' : 'D에서 천천히 출발'} · 밀림 ${(rollbackMax * 100).toFixed(0)}cm`
          : s > bay.center - 18 && s < bay.center + 8.5
            ? !parked
              ? d < 2
                ? s < bay.center + radius - 0.35
                  ? `T자 1/4 진입 · 통로 중앙 유지 · 정지 지점까지 ${(bay.center + radius - 0.12 - s).toFixed(1)}m (여유 ${clearCm}cm)`
                  : `T자 2/4 후진 시작 · 정지 후 R 기어, 핸들을 오른쪽 끝까지 감고 후진하세요 (여유 ${clearCm}cm)`
                : align > 0.14
                  ? `T자 2/4 회전 진입 · 오른쪽 거울로 모서리를 보며 차체를 나란히 맞추세요 (${Math.round((align * 180) / Math.PI)}° 남음 · 여유 ${clearCm}cm)`
                  : `T자 3/4 확인선 후진 · 핸들을 0°로 풀고 확인선까지 ${(bay.aisle / 2 + bay.length - bay.confirm - d).toFixed(2)}m 더 후진하세요`
              : !braked
                ? 'T자 4/4 확인 완료 · 완전히 멈춘 뒤 주차브레이크(P)를 체결하세요'
                : `T자 출차 · 주차브레이크 해제 → ${manual ? '1단' : 'D'} 전진 → 모서리 통과 후 오른쪽으로 끝까지 감으세요`
            : ''
    state.hint = !moving
      ? '좌측 방향지시등을 켜고 출발하세요'
      : onSlope
        ? front < stop[0]
          ? '경사로 정지 구간에서 3초 정지하세요'
          : '정지 유지 · ' + Math.max(0, Math.ceil((180 - hold) / 60)) + '초'
        : front > cross - 24 && front <= cross
          ? '신호에 따라 좌회전하세요'
          : s > bay.center - 22 && s < bay.center + 7.5
            ? !parked
              ? '오른쪽 직각주차 · 확인선까지 후진하세요'
              : !braked
                ? '정지 후 주차브레이크를 채우세요'
                : '주차브레이크를 풀고 출차하세요'
            : s >= begin - 10 && s < end
              ? s < end - 10
                ? '가속 구간입니다'
                : '감속하세요'
              : turn && turn.start - s < 20
                ? turn.k < 0
                  ? '좌회전하세요'
                  : '우회전하세요'
                : s > track.length - 24
                  ? '우측 방향지시등을 켜고 종료선을 지나 정지하세요'
                  : '직진하세요'
    state.order = !moving
      ? '출발하세요'
      : onSlope
        ? '경사로 구간입니다'
        : front > cross - 24 && front <= cross
          ? '교차로에서 좌회전하세요'
          : s > bay.center - 22 && s < bay.center + 7.5
            ? '직각주차 구간입니다'
            : s >= begin - 10 && s < end
              ? '가속 구간입니다'
              : turn && turn.start - s < 20
                ? turn.k < 0
                  ? '좌회전하세요'
                  : '우회전하세요'
                : s > track.length - 24
                  ? '종료 지점입니다'
                  : ''
    if (old < surprise && s >= surprise) {
      emergency = 1
      alarm = t
    }
    if (emergency === 1) {
      state.hint = '돌발! 즉시 정지하세요'
      state.order = '돌발!'
      if (t - alarm > 2 + 1e-9) hit('sudden', (t - alarm).toFixed(2) + '초', '2초 안에 정지')
      if (stopped) {
        emergency = 2
        alarm = t
      }
    } else if (emergency === 2) {
      state.hint = '비상등을 켜세요'
      state.order = '돌발!'
      if (t - alarm > 3 + 1e-9 || !stopped) hit('sudden', '비상등 지연', '정지 후 3초 이내')
      if (c.hazard || !stopped || t - alarm > 3 + 1e-9) emergency = 3
    } else if (emergency === 3) {
      state.hint = '비상등을 끄고 출발하세요'
      if (!stopped) {
        if (c.hazard) hit('sudden', '비상등 켜짐', '출발 전 해제')
        emergency = 4
      }
    }
    if ((part && part.end < track.length && s >= part.end) || (s >= track.length && stopped))
      state.done = true
    old = s
    previousFront = front
    oldGear = c.gear
    oldD = d
  }
  return { state, judge }
}
