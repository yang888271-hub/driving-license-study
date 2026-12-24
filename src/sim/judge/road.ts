import { examCar } from '../core/examCar'
import { LICENSE } from '../../lib/exam'
import type { TestItem } from '../../lib/types'
import type { Vehicle, ControlState } from '../core/vehicle'
import { PACE } from '../core/condition'
import { signal, rng, type Track, type Config } from '../core/track'
import { recorder } from './events'
import { traffic, situations } from '../traffic/city'

const numberId = (n: number) => String(n).padStart(2, '0')
const excluded = ['19', '22', 'dq_condition']
const estimates =
  '02 07 09 10 15 16 17 18 21 23 26 27 29 36 37 39 40 42 dq_danger dq_pedestrian dq_emergency dq_schoolbus'.split(
    ' ',
  )
export const roadKinds = Object.fromEntries(
  [
    ...Array.from({ length: 46 }, (_, i) => numberId(i + 1)),
    ...'dq_ability dq_signal dq_zone dq_center dq_speed dq_belt dq_danger dq_pedestrian dq_emergency dq_schoolbus dq_condition'.split(
      ' ',
    ),
  ].map((id) => ['road_' + id, excluded.includes(id) ? '제외' : estimates.includes(id) ? '추정' : '자동']),
)
type Head = { left: number; right: number }
export function roadJudge(track: Track, cfg: Config, items: TestItem[], world = traffic) {
  const map = track.city!,
    log = recorder(items),
    phase = rng(cfg.seed)() * 32 + track.route!.signalOffset
  const part = track.sections[cfg.section],
    start = part?.start ?? 0,
    nose = examCar(cfg.license).front,
    manual = LICENSE[cfg.license].manual
  const sim = world(track, cfg, phase)
  const state = {
    s: start,
    d: 0,
    t: 0,
    section: Math.max(0, cfg.section),
    hint: '안전띠를 매고 시동을 거세요',
    // 실전에서 보여 줄 시험관 지시. 길 안내만 하고 조작 방법이나 정답은 넣지 않는다.
    order: '안전띠를 매고 시동을 거세요',
    notice: '',
    done: false,
    red: false,
    phase,
    events: log.events,
  }
  let ticks = 0,
    still = 0,
    priorV = 0,
    priorSteer = 0,
    stall = 0,
    started = false,
    launch = 0,
    ability = 0
  let slow = 0,
    coast = 0,
    rev = 0,
    lastDirection = 0,
    swings = 0,
    oscillations = 0,
    lastSwing = 0,
    clutched = -Infinity,
    siren = 0
  let lane = 0,
    priorChange = -100,
    changing = 0,
    changeEnd = -100,
    changeSignal = 'off',
    signalSince = -1
  let stoppedAtCross = false,
    stoppedForBus = false,
    priorHazard = false,
    priorStall = false,
    finish = 0,
    lastStop = start
  let unbraked = 0,
    geared = 0,
    blocked = 0,
    announced = '',
    until = 0,
    directed = '',
    directedUntil = 0
  const cues: { s: number; label: string; coach?: boolean }[] = [
    ...track.turns.map((q) => ({
      s: q.start,
      label: q.angle === -180 ? '유턴' : q.k < 0 ? '좌회전' : '우회전',
    })),
    { s: map.crossing, label: '신호 없는 교차로 · 일시정지', coach: true },
    { s: map.zone[0], label: '어린이보호구역', coach: true },
    ...(map.tunnel ? [{ s: map.tunnel[0], label: '터널 구간 · 전조등 확인', coach: true }] : []),
    ...map.lanes.map(([s, , to]) => ({ s, label: to ? '오른쪽 차로 변경' : '왼쪽 차로 변경' })),
    { s: track.length, label: '종료' },
  ].sort((a, b) => a.s - b.s)
  function judge(a: Vehicle, c: ControlState, head: Head = { left: -Infinity, right: -Infinity }) {
    const prev = state.s,
      { s, d, error } = track.locate(a, prev),
      t = ++ticks / 60
    const env = sim.update(s, d, t, a.v, c.blinker)
    const v = Math.round(Math.abs(a.v) * 3600000) / 1000000,
      acc = (a.v - priorV) * 60,
      front = s + a.base + nose
    const section =
      cfg.section >= 0
        ? cfg.section
        : track.sections.reduce(
            (best, q, i) => (Math.abs(q.start - s) < Math.abs(track.sections[best].start - s) ? i : best),
            0,
          )
    Object.assign(state, { s, d, t, section, notice: '' })
    const emit = log.frame(t, a, s, section)
    function hit(id: number | string, value: string, limit: string) {
      if (cfg.mode !== 'free') emit('road_' + (typeof id === 'number' ? numberId(id) : id), value, limit)
    }
    const zone = s >= map.zone[0] && s <= map.zone[1],
      limit = zone ? map.schoolLimit : map.limit
    const speed = v.toFixed(1) + ' km/h'
    const turn = track.turns.find((q) => front >= q.start - 4 && s <= q.end)
    const crossing = front >= map.crossing - 24 && s < map.crossing + 14
    const junction = map.signals.findIndex((u) => front >= u - 32 && s <= u + 12)
    const light = map.signals[junction],
      red = junction >= 0 && signal(t, phase + junction * 7)
    state.red = red
    const wait =
      red ||
      env.front < 35 ||
      env.pedestrian ||
      env.sudden ||
      env.event >= 0 ||
      !!turn ||
      crossing ||
      junction >= 0 ||
      s > track.length - 45
    const approaching =
      map.signals.some((u) => u >= front && u - front <= 30) || Math.abs(map.crossing - front) < 30
    const neutral = manual ? c.gear === 'N' : c.selector === 'N' || c.selector === 'P'
    const going = v >= 0.36
    if (going && still >= 12) {
      launch = t
      swings = 0
    }
    still = going ? 0 : still + 1
    if (still === 12) lastStop = s
    stall = a.stalled ? stall + 1 : 0
    if (!c.seatbelt && (going || started || t > 10)) hit('dq_belt', '미착용', '운전 중 착용')
    if (!c.doorClosed && (going || started)) hit(1, '문 열림', '문 닫힘')
    if (!started && going) {
      started = true
      launch = t
      if (cfg.inspection < 4) hit(2, cfg.inspection + '방향', '4방향')
      if (c.blinker !== 'left') hit(11, c.blinker, '좌측 신호')
    }
    if (c.parkingBrake && (going || (c.throttle > 0.2 && !neutral))) hit(3, '체결 상태', '주차브레이크 해제')
    // 중립으로 기다리다가 출발하려고 기어를 넣는 것은 감점하지 않는다.
    geared = manual && still && !neutral ? geared + 1 : 0
    if (geared >= 600 && s < track.length && started) hit(4, '10초 이상', '중립')
    if ((!started && t >= 20) || (started && still >= 1200 && !wait)) hit(5, '20초 경과', '20초 안에 출발')
    if (stall >= 600) hit(6, '10초 경과', '10초 안에 재시동')
    blocked = started && still >= 12 && !wait ? blocked + 1 : 0
    if (blocked >= 300) hit(7, '불필요한 정지 5초', '원활한 통행')
    if (a.stalled) hit(8, '시동 꺼짐', '시동 유지')
    const jerk = going && Math.abs(c.steer - priorSteer) > 0.5 && v > 15
    const rapid = acc > 3 && t - launch < 1
    // 엔진 제동만으로 줄어든 속도는 급브레이크가 아니다.
    const braking = c.brake > 0.25 || c.parkingBrake || (!manual && c.selector === 'P')
    const hard = braking && acc < -4 && !env.pedestrian && !env.sudden && env.front > 12 && env.event < 0
    if (rapid || jerk || a.rpm >= 4500)
      hit(
        9,
        jerk ? '급조향' : a.rpm >= 4500 ? '과회전' : acc.toFixed(1) + ' m/s²',
        '3 m/s² 이하 · 부드러운 조작',
      )
    if (c.clutch > 0.3) clutched = t
    if (Math.abs(acc) > 0.5 && Math.sign(acc) !== lastDirection) {
      // 수동 변속으로 잠깐 느려졌다 빨라지는 것은 가감속 반복으로 세지 않는다.
      if (t - clutched > 1.5) {
        if (t - lastSwing > 5) oscillations = 0
        lastSwing = t
        oscillations++
      }
      lastDirection = Math.sign(acc)
      if (t - launch < 2) swings++
    }
    if (swings >= 4 && t - launch < 2) hit(10, swings + '회', '2초간 4회 미만')
    if (started && s - start < 4 && c.blinker !== 'left') hit(12, '출발 신호 중지', '진입까지 유지')
    if (s - start >= 14 && s - start < 30 && c.blinker === 'left') hit(13, '출발 신호 지속', '진입 뒤 해제')
    if (c.ignition === 'start' && priorRPM > 0) hit(14, '시동 중 재조작', '시동 전만 조작')
    // 비·눈·안개에는 줄여 달리는 것이 맞으므로 느리다고 보는 기준도 낮춘다.
    const least = limit * 0.6 * PACE[cfg.weather ?? 'clear']
    // 속도를 올리는 중이거나 곧 줄여야 하는 곳 앞이면 느리다고 보지 않는다.
    const easing = acc > 0.3 || [map.crossing, map.zone[0], ...track.turns.map((q) => q.start)].some((u) => u > s && u - s < 80)
    slow = !wait && going && v < least && s - start > 20 ? slow + (easing ? 0 : 1) : 0
    if (slow >= 600) hit(15, speed, '10초간 ' + least.toFixed(0) + ' km/h 미만')
    if (!wait && oscillations >= 8) hit(16, '가감속 반복', '속도 유지')
    rev = manual && a.rpm > 3800 && Number(c.gear) < 3 ? rev + 1 : 0
    if (rev >= 180) hit(17, '저단 고회전', '상향 변속')
    coast =
      manual && going && !approaching && (neutral || c.clutch > 0.9) && s < track.length - 30 ? coast + 1 : 0
    if (coast >= 180) hit(18, '3초 타력 주행', '기어 연결')
    const unheld =
      still >= 12 &&
      started &&
      !c.parkingBrake &&
      !c.brake &&
      Math.abs(a.v) < 0.01 &&
      !c.throttle &&
      s < track.length
    unbraked = unheld ? unbraked + 1 : 0
    // 수동은 기어를 넣고 클러치를 놓아 출발하는 2초 동안 제동이 없어도 된다.
    if (unbraked > (manual && !neutral ? 120 : 0))
      hit(20, '제동 없음', '정지 중 제동')
    if (hard) hit(21, (-acc).toFixed(1) + ' m/s²', '4 m/s² 이하')
    if (turn && turn.k > 0 && prev < turn.start && s >= turn.start && t - head.right > 3)
      hit(23, '오른쪽 미확인', '3초 안에 고개 돌리기')
    if (env.side < 1) hit(24, env.side.toFixed(2) + ' m', '1 m 이상')
    // 안내한 구간 안에 차로를 옮기지 않았거나, 회전에 맞지 않는 차로에서 돌 때
    for (const [from, by, to] of map.lanes)
      if (from >= start && prev < by && s >= by && lane !== to)
        hit(25, '진로변경 미이행', to ? '오른쪽 차로' : '왼쪽 차로')
    const side = turn && turn.k > 0 ? 1 : 0
    if (turn && prev < turn.start && s >= turn.start && lane !== side)
      hit(25, (lane ? '오른쪽' : '왼쪽') + ' 차로에서 ' + (side ? '우회전' : '좌회전'), side ? '오른쪽 차로' : '왼쪽 차로')
    if (lane === 1 && env.rear < 6 && env.closing < -2 && env.side < 2) hit(26, '우측 추월', '좌측 추월')
    if (Math.abs(d - 1.75) < 0.8 && env.blocked) hit(27, '정체 구간 끼어들기', '앞차 대기')
    if (d > 4.44 || d < -0.94 || error > 6) hit(28, d.toFixed(2) + ' m', '차로 안쪽')
    if (c.blinker !== 'off' && c.blinker !== priorSignal) signalSince = s
    if (c.blinker === 'off') signalSince = -1
    const nextLane = d > 1.75 ? 1 : 0
    const uturn = turn?.angle === -180 && prev < turn.start && s >= turn.start
    if (lane !== nextLane || uturn) {
      const dir = uturn || !nextLane ? 'left' : 'right'
      if (t - head[dir] > 3) hit(29, '고개 확인 누락', '3초 안에 사각 확인')
      if (c.blinker !== dir) hit(30, c.blinker, dir === 'left' ? '좌측' : '우측')
      else if (s - signalSince < 30) hit(31, (s - signalSince).toFixed(1) + ' m', '30 m 전 신호')
      if (s - priorChange < 15 && t - head[dir] > 3) hit(34, '연속 차로 변경', '안전 확인')
      if (!uturn && (crossing || junction >= 0 || !!turn)) hit(35, '교차로 진로변경', '변경 금지')
      // 들어가는 차로의 뒤차만 본다. 지금 차로의 뒤차(긴급차 등)는 관계없다.
      const reach = Math.min(
        ...env.actors
          .filter((o) => o.kind !== 'person' && !o.cross && o.v > a.v && o.s < s && Math.abs(o.d - nextLane * 3.5) < 1.7)
          .map((o) => (s - o.s) / (o.v - a.v)),
      )
      if (!uturn && reach < 3) hit(36, reach.toFixed(1) + '초', '충돌 예상 3초 이상')
      lane = nextLane
      priorChange = s
      changing = uturn ? turn!.end : s + 4
      changeSignal = dir
    }
    if (changing > 0 && s < changing && c.blinker !== changeSignal) hit(32, '신호 중지', '변경 완료까지 유지')
    if (changing > 0 && s >= changing) {
      changeEnd = s
      changing = 0
    }
    if (changeEnd >= 0 && c.blinker !== changeSignal) changeEnd = -100
    if (changeEnd >= 0 && s >= changeEnd + 10) hit(33, '10 m 지속', '10 m 안에 해제')
    if ((turn || crossing) && v > 20) hit(37, speed, '앱 기준 20 km/h 이하')
    if (crossing && still >= 12 && front <= map.crossing && front >= map.crossing - 5) stoppedAtCross = true
    // 일시정지 표지가 있는 신호 없는 교차로: 정지선 앞에서 서고, 가로지르는 차를 먼저 보낸다.
    if (front > map.crossing && prev + a.base + nose <= map.crossing) {
      if (!stoppedAtCross) hit(38, '미정지', '신호 없는 교차로 정지선 앞 일시정지')
      if (env.cross < 3) hit(42, '교차 차량 ' + env.cross.toFixed(1) + '초 앞 진입', '교차 차량 먼저')
    }
    if (turn && Math.abs(d - side * 3.5) > 1.1) hit(39, '회전 궤적 이탈', '유도선 따라 회전')
    if (turn && env.side < 1 && going) hit(40, '회전 차량 근접', '통행 방해 금지')
    if (junction >= 0 && front > light && env.blocked && still >= 12)
      hit(41, '교차로 안 정차', '진출 공간 확보')
    if (turn?.angle === -90 && env.crossTraffic && going && prev < turn.start && s >= turn.start)
      hit(42, '맞은편 차량 접근', '선진입 차량 양보')
    if (
      (crossing && v > 20) ||
      (still >= 12 &&
        ((junction >= 0 && front > light && front < light + 4) ||
          (front > map.crossing && front < map.crossing + 4)))
    )
      hit(43, '횡단보도 서행·정지선 위반', '정지선 전 정지')
    const hazard = rapid || hard || jerk
    if (hazard && !priorHazard) ability++
    if (a.stalled && !priorStall) ability++
    if (ability >= 3) hit('dq_ability', ability + '회', '3회 미만')
    if (env.collision || s < lastStop - 1 || error > 7)
      hit('dq_danger', env.collision ? '충돌' : '후퇴·경로 이탈', '안전거리 확보')
    if (red && front > light && prev + a.base + nose <= light)
      hit('dq_signal', '적색 진입', '정지선 앞 대기')
    if (env.pedestrian && going && env.actors.some((o) => o.kind === 'person' && !o.dash && o.s - s < 5 && o.s > s))
      hit('dq_pedestrian', '보행자 통행 방해', '횡단 완료까지 대기')
    if (zone && v > limit) hit('dq_zone', speed, limit + ' km/h 이하')
    if (d < -0.94 && !uturn) hit('dq_center', d.toFixed(2) + ' m', '중앙선 우측')
    if (v > limit + 10) hit('dq_speed', speed, limit + 10 + ' km/h 이하')
    if (
      env.event === 0 &&
      env.actors.some((o) => o.kind === 'ambulance' && s - o.s >= 0 && s - o.s < 12) &&
      lane === 0 &&
      going
    ) {
      // 오른쪽 신호를 켜고 비켜 주는 중이거나 옆 차 때문에 못 비키면 5초까지 기다려 준다.
      const giving =
        c.blinker === 'right' &&
        (d > 0.4 || env.actors.some((o) => Math.abs(o.d - 3.5) < 1 && o.s - s > -12 && o.s - s < 14))
      siren = giving ? siren + 1 : 300
      if (siren >= 300) hit('dq_emergency', '긴급차 진로 방해', '오른쪽으로 양보')
    }
    if (env.event === 1 && still >= 12 && s >= map.events[1] - 35) stoppedForBus = true
    if (env.event === 1 && front >= map.events[1] - 4 && !stoppedForBus)
      hit('dq_schoolbus', '통학버스 통과', '일시정지')
    if (s >= track.length && still >= 12) {
      finish++
      if (
        finish >= 300 ||
        (c.parkingBrake && !a.rpm && (manual ? c.gear === 1 || c.gear === 'R' : c.selector === 'P'))
      ) {
        if (!c.parkingBrake) hit(44, '미체결', '주차브레이크')
        if (a.rpm) hit(45, '시동 켜짐', '시동 끄기')
        if (manual ? c.gear !== 1 && c.gear !== 'R' : c.selector !== 'P')
          hit(46, String(manual ? c.gear : c.selector), manual ? '1단 또는 후진' : 'P')
        state.done = true
      }
    }
    for (const cue of cues)
      for (const dist of [300, 100]) {
        if (prev < cue.s - dist && s >= cue.s - dist) {
          announced = dist + 'm 앞 ' + cue.label
          until = t + 4
          if (!cue.coach) {
            directed = announced
            directedUntil = until
          }
        }
      }
    const next = cues.find((cue) => cue.s > s - 3)
    state.hint =
      s >= track.length - 15
        ? '종료선을 지나 정지 후 주차브레이크, 시동 끄기, 주차 기어'
        : !started
          ? '안전띠와 좌측 신호를 확인하고 출발하세요'
          : env.sudden
            ? '아이가 뛰어나와요! 멈추세요'
            : env.event >= 0
              ? situations[env.event]
            : env.pedestrian
              ? '횡단 보행자 주의'
              : crossing && front <= map.crossing && env.cross < 3.5
                ? '교차 차량이 지나가요 · 기다리세요'
              : red
                ? '적색 신호입니다'
                : t < until
                  ? announced
                  : next && next.s - s < 60
                    ? next.label
                    : zone
                      ? '어린이보호구역 · 30 km/h'
                      : '직진 · 제한 ' + limit + ' km/h'
    const turnTo = cues.find((cue) => !cue.coach && cue.s > s - 3)
    state.order =
      s >= track.length - 15
        ? '종료 지점입니다'
        : !started
          ? a.rpm
            ? '출발하세요'
            : '안전띠를 매고 시동을 거세요'
          : env.event === 0
            ? '사이렌이 들려요' // 사이렌 소리를 대신하는 자막
            : t < directedUntil
              ? directed
              : turnTo && turnTo.s - s < 60
                ? turnTo.label
                : ''
    if ((part && s >= part.end) || env.collision) state.done = true
    priorRPM = a.rpm
    priorSignal = c.blinker
    priorStall = a.stalled
    priorHazard = hazard
    priorV = a.v
    priorSteer = c.steer
  }
  let priorRPM = 0,
    priorSignal = 'off'
  return { state, judge, env: sim.env, actors: sim.env.actors }
}
