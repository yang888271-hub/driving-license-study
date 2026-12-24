import data from '../../public/data/sim/skill_course_01.json'
import map from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import criteria from '../../public/data/road_test.json'
import type { TestItem } from '../../src/lib/types'
import { condition, PACE } from '../../src/sim/core/condition'
import { roadTrack, signal, type Config } from '../../src/sim/core/track'
import { controls, shift, step, vehicle, wheelRPM, type ControlState, type Vehicle } from '../../src/sim/core/vehicle'
import { roadJudge } from '../../src/sim/judge/road'

export const items = criteria.items as TestItem[]
export const tracks = routes.map((route) => roadTrack(data, map, route))

// 원하는 가감속을 페달로 바꾼다. 수동은 변속과 클러치까지 다룬다.
function autoFeet(a: Vehicle, c: ControlState, acc: number, hold: boolean) {
  const need = acc + 0.08 + 0.003 * a.v * a.v
  c.throttle = need > -1.2 ? Math.max(0, (a.v + need / 1.3 - 6 / 3.6) / 24) : 0
  const engine = Math.max(-1.2, (6 / 3.6 + 24 * c.throttle - a.v) * 1.3)
  c.brake = hold ? 0.35 : Math.max(0, (engine - need) / 8)
}
function manualFeet() {
  let next: 1 | 2 | 3 = 1
  // 지금 클러치 위치에서 엔진이 잡아 주는 만큼을 빼고 제동한다.
  const brake = (a: Vehicle, c: ControlState, need: number) => {
    const probe = { ...a },
      dt = 1 / 60
    step(probe, { ...c, throttle: 0, brake: 0 }, () => 0)
    const free = (probe.v - a.v) / dt
    c.throttle = 0
    c.brake = Math.min(1, Math.max(0, (free - need) / 8))
  }
  return (a: Vehicle, c: ControlState, acc: number, hold: boolean) => {
    if (hold || (acc < 0 && a.v < 1.5)) {
      // 멈출 때는 클러치를 밟고, 서고 나면 중립에 둔다.
      c.clutch = 1
      brake(a, c, acc)
      if (hold) c.brake = 0.35
      if (a.v < 0.05) shift(c, 'N')
      next = 1
      return
    }
    if (c.gear === 'N') next = 1
    else if (c.gear === 1 && a.v > 4.2) next = 2
    else if (c.gear === 2 && a.v > 8) next = 3
    else if (c.gear === 3 && a.v < 6) next = 2
    else if (c.gear === 2 && a.v < 3) next = 1
    if (c.gear !== next) {
      c.clutch = Math.min(1, c.clutch + 0.1)
      brake(a, c, Math.min(0, acc))
      shift(c, next)
      return
    }
    c.clutch = Math.max(0, c.clutch - 1 / 72)
    if (acc < 0) return brake(a, c, acc)
    // 출발은 공회전 반클러치로 부드럽게 한다.
    const launch = next === 1 && c.clutch > 0
    const rpm = launch ? 800 : wheelRPM(a.v + (acc + 0.08 + 0.003 * a.v * a.v) / 5, next)
    c.throttle = Math.min(0.6, Math.max(0, (rpm - 800) / 4000))
    c.brake = 0
  }
}

/** 규칙을 지키며 노선 하나를 끝까지 달리는 운전자 */
export function drive(extra: Partial<Config> = {}) {
  const cfg: Config = {
    test: 'road',
    mode: 'exam',
    license: '1a',
    voice: false,
    route: 0,
    section: -1,
    inspection: 4,
    seed: 688,
    ...extra,
  }
  const track = tracks[cfg.route],
    city = track.city!,
    { license } = cfg
  const { state: r, judge, actors, env } = roadJudge(track, cfg, items)
  const a = Object.assign(vehicle(license), track.at(0)),
    c = controls(),
    feet = (license === '1m' || license === '2m') ? manualFeet() : autoFeet
  const pace = PACE[cfg.weather ?? 'clear'] * (cfg.weather && cfg.weather !== 'clear' ? 0.95 : 1),
    most = cfg.weather === 'snow' ? 2.6 : 2.9
  c.ignition = 'start'
  c.seatbelt = true
  step(a, c, track.height)
  judge(a, c)
  c.ignition = 'on'
  c.parkingBrake = false
  if (license === '1a' || license === '2a') c.selector = 'D'
  const head = { left: -Infinity, right: -Infinity }
  const gears = new Set<unknown>()
  // 차로 변경: 신호를 켠 자리(sign), 움직이기 시작한 자리(from), 선을 넘은 자리(over)
  let lane = 0,
    move: { to: number; sign: number; from: number; over: number } | null = null
  let fast = 0,
    met = 0,
    dodge = 0,
    yielding = 0,
    waited = 0,
    bus = 0,
    end = 0
  for (let i = 0; i < 90000 && !r.done && !r.events.length; i++) {
    const { s, t } = r,
      ref = track.at(s)
    const turn = track.turns.find((q) => s < q.end)
    let plan = 0
    for (const [from, , to] of city.lanes) if (s >= from) plan = to
    const siren = actors.some((o) => o.kind === 'ambulance' && o.s < s + 6)
    if (siren) plan = 1
    c.blinker = s < 7 ? 'left' : 'off'
    let target = 12 * pace
    if (!move && plan !== lane) move = { to: plan, sign: s, from: 0, over: 0 }
    if (move) {
      const d = move.to * 3.5,
        dir = move.to ? 'right' : 'left'
      const near = actors.filter((o) => o.kind !== 'person' && !o.cross && o.v >= 0 && Math.abs(o.d - d) < 1.8)
      const blocked = near.some((o) => {
        const gap = o.s - s
        return gap > -9 - Math.max(0, o.v - a.v + 1) * 4 && gap < 13
      })
      if (!move.from) {
        c.blinker = dir
        if (s - move.sign > 32 && !blocked) move.from = s
        else target = Math.min(target, 9 * pace)
      } else if (!move.over) {
        c.blinker = dir
        if (r.d > 1.75 === !!move.to) move.over = s
      } else if (s < move.over + 6) c.blinker = dir
      if (c.blinker === dir) head[dir] = t
    }
    let d = lane * 3.5,
      slope = 0
    if (move?.from) {
      const span = Math.max(26, a.v * 4.2),
        u = Math.min(1, (s - move.from) / span),
        by = (move.to - lane) * 3.5
      d += (by * (1 - Math.cos(u * Math.PI))) / 2
      slope = (by * Math.PI * Math.sin(u * Math.PI)) / 2 / span
      if (u >= 1 && s > move.over + 6 && move.over) {
        lane = move.to
        move = null
      }
    }
    if (turn && turn.start - s < 40) {
      target = 4
      c.blinker = turn.k < 0 ? 'left' : 'right'
      head[c.blinker] = t
    }
    if (s > city.zone[0] - 35 && s < city.zone[1]) target = Math.min(target, 7.8)
    if (s > city.crossing - 65 && s < city.crossing + 14) target = Math.min(target, 4.7)
    let stop = Infinity
    for (const [j, u] of city.signals.entries()) {
      const left = (t + r.phase + j * 7) % 32
      if (s > u - 70 && s < u - 4 && (signal(t + 1 / 60, r.phase + j * 7) || (left > 25 && (a.v < 0.5 || (a.v * a.v) / 5 < u - 4.6 - s))))
        stop = Math.min(stop, u - 5)
    }
    if (s < city.crossing - 4) {
      // 정지선 앞에 1.5초 서고, 보행자와 교차 차량이 없을 때 나간다.
      if (s > city.crossing - 6.5 && a.v < 0.1) waited++
      if (waited < 90 || (t + r.phase + city.signals.length * 7) % 32 < 14 || env.cross < 4) stop = Math.min(stop, city.crossing - 5)
    }
    if (env.event === 1) {
      if (a.v < 0.1 && s > city.events[1] - 20) bus++
      if (bus < 60 && s < city.events[1] - 6) stop = Math.min(stop, city.events[1] - 13)
    }
    if (s >= track.length && a.v < 0.1) end++
    stop = Math.min(stop, track.length + 1)
    if (
      turn?.angle === -90 &&
      s > turn.start - 45 &&
      s < turn.start - 3 &&
      (actors.some((o) => o.v < 0 && Math.abs(o.s - turn.start - 8 + (o.v * (turn.start - s)) / Math.max(1.5, (a.v + 4) / 2)) < 46) ? (yielding = 90) : yielding-- > 0)
    )
      stop = Math.min(stop, Math.max(s, turn.start - 6))
    if (stop < Infinity) target = Math.min(target, Math.sqrt(Math.max(0, 4 * (stop - s - 0.25))))
    // 앞차와 간격 유지. 옮겨 갈 차로의 차도 함께 본다.
    for (const o of actors) {
      if (o.kind === 'person' || o.cross || o.v < 0) continue
      if (Math.abs(o.d - r.d) > 1.9 && !(move?.from && Math.abs(o.d - move.to * 3.5) < 1.8)) continue
      const gap = o.s - s - (license.startsWith('2') ? 3.5 : 3.84) - (o.kind === 'bus' ? 3.8 : 2.2)
      if (gap > -3 && o.s > s) target = Math.min(target, Math.max(0, o.v * 0.95 + (gap - 3 - o.v * 1.5) * 0.5))
    }
    const kid = actors.find((o) => o.dash && o.d < 5.6 && o.d > r.d - 2.2 && o.s > s)
    dodge = kid ? dodge + 1 : 0
    if (dodge === 1) met++
    if (dodge > 42) target = 0
    const k = turn && s >= turn.start ? turn.k / (1 - turn.k * d) : 0
    c.steer = Math.max(
      -1,
      Math.min(1, (Math.atan(k * a.base) * 180) / 35 / Math.PI + (ref.yaw + slope - a.yaw) * 1.4 + (d - r.d) * 0.27),
    )
    const acc = Math.max(-most, Math.min(pace < 1 ? 1.6 : 2.4, (target - a.v) * (target > a.v ? 1.5 : 5)))
    feet(a, c, acc, a.v < 0.35 && (target < 0.1 || stop - s < 1))
    if (dodge > 42) {
      c.throttle = 0
      if (a.v > 0.35) c.brake = 1
      if (license === '1m' || license === '2m') c.clutch = 1
    }
    if (a.v > 1) gears.add(c.gear)
    if (end > 20) {
      c.ignition = 'off'
      c.parkingBrake = true
      if (license === '1a' || license === '2a') c.selector = 'P'
      else shift(c, 1)
    }
    step(a, c, track.height, condition(cfg, track, s, t))
    judge(a, c, head)
    if (a.v * 3.6 >= 40) fast += a.v / 60
  }
  return { state: r, fast, met, gears, v: a.v, c, actors, selected: env.selected }
}
