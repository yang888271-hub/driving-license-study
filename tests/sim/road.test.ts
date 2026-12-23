import { it, expect } from 'vitest'
import data from '../../public/data/sim/skill_course_01.json'
import map from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import criteria from '../../public/data/road_test.json'
import { roadJudge, roadKinds } from '../../src/sim/judge/road'
import { scoreMarks } from '../../src/lib/marks'
import { marks } from '../../src/sim/judge/events'
import type { TestItem } from '../../src/lib/types'
import { condition } from '../../src/sim/core/condition'
import { roadTrack, signal, type Config } from '../../src/sim/core/track'
import { keyboard } from '../../src/sim/input/keyboard'
import { vehicle, controls, step, shift, wheelRPM, type Vehicle, type ControlState } from '../../src/sim/core/vehicle'
const items = criteria.items as TestItem[]
it('자동 32 · 추정 22 · 제외 3', () => {
  expect(Object.keys(roadKinds).sort()).toEqual(items.map((i) => i.id).sort())
  expect(['자동', '추정', '제외'].map((k) => Object.values(roadKinds).filter((v) => v === k).length)).toEqual(
    [32, 22, 3],
  )
})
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
type Drive = { name: string; license: '1a' | '1m'; route: (typeof routes)[number]; extra?: Partial<Config>; note?: string }
const drives: Drive[] = (['1a', '1m'] as const).flatMap((license) =>
  routes.map((route) => ({ name: route.name, license, route, note: '' })),
)
// 아이를 피해 끝까지 밟아 서거나, 눈길을 절반 속도로 달려도 감점이 없어야 한다.
for (const license of ['1a', '1m'] as const)
  drives.push({ name: 'A', license, route: routes[0], extra: { dash: true }, note: '· 뛰어나온 아이' })
drives.push({ name: 'A', license: '1a', route: routes[0], extra: { weather: 'snow', dash: true }, note: '· 눈길' })
drives.push({ name: 'A', license: '1a', route: routes[0], extra: { weather: 'fog', wind: true, load: true, flat: true }, note: '· 안개·바람·짐·타이어' })
it.each(drives)('$name 노선 $license $note · 100점', ({ route, license, extra }) => {
  const track = roadTrack(data, map, route)
  expect(track.length).toBeGreaterThanOrEqual(5000)
  const cfg = {
    test: 'road',
    mode: 'exam',
    license,
    voice: false,
    route: routes.indexOf(route),
    section: -1,
    inspection: 4,
    seed: 688,
    ...extra,
  } as const
  const slow = extra?.weather ? 0.55 : 1
  let met = 0,
    dodge = 0,
    yielding = 0
  const { state: r, judge, actors } = roadJudge(track, cfg, items)
  const a = Object.assign(vehicle(cfg.license), track.at(0))
  const c = controls()
  const feet = license === '1m' ? manualFeet() : autoFeet
  const gears = new Set<unknown>()
  c.ignition = 'start'
  c.seatbelt = true
  step(a, c, track.height)
  judge(a, c)
  c.ignition = 'on'
  c.parkingBrake = false
  if (license === '1a') c.selector = 'D'
  const head = { left: -Infinity, right: -Infinity }
  const stops = [map.crossing - 5, map.events[1] - 18, track.length + 1]
  const held = stops.map(() => 0)
  const changes = [
    [170, 240, 1],
    [392, 462, -1],
    [2440, 2510, 1],
    [2790, 2860, -1],
  ]
  let peak = 0,
    fast = 0
  for (let i = 0; i < 72000 && !r.done; i++) {
    const s = r.s,
      ref = track.at(s),
      t = r.t
    let lane = 0,
      slope = 0
    c.blinker = s < 7 ? 'left' : 'off'
    for (const [start, end, dir] of changes) {
      const u = Math.min(1, Math.max(0, (s - start) / (end - start)))
      lane += dir * 1.75 * (1 - Math.cos(u * Math.PI))
      slope += (dir * 1.75 * Math.PI * Math.sin(u * Math.PI)) / (end - start)
      if (s > start - 12 && s < end - 25) {
        c.blinker = dir > 0 ? 'right' : 'left'
        head[c.blinker] = t
      }
    }
    const turn = track.turns.find((q) => s < q.end)
    let target = 12 * slow
    if (turn && turn.start - s < 40) {
      target = 4
      c.blinker = turn.k < 0 ? 'left' : 'right'
      head[c.blinker] = t
    }
    if (s > map.zone[0] - 35 && s < map.zone[1]) target = 7.8
    if (s > map.crossing - 65 && s < map.crossing + 6) target = 4.7
    let stop = Infinity
    for (const [j, u] of map.signals.entries()) {
      if (
        s > u - 70 &&
        s < u - 4 &&
        (signal(t + 1 / 60, r.phase + j * 7) || ((t + r.phase + j * 7) % 32 > 25 &&
            (slow < 1 ? a.v < 0.5 || (a.v * a.v) / 5 < u - 4.6 - s : s < u - 18)))
      )
        stop = Math.min(stop, u - 5)
    }
    stops.forEach((u, j) => {
      if (s >= u - 1 && a.v < 0.1) held[j]++
      if (held[j] < (j === 0 ? 90 : 240) && s < u + 1) stop = Math.min(stop, u)
    })
    if (s < map.crossing - 4 && (t + r.phase + 35) % 32 < 14) stop = Math.min(stop, map.crossing - 5)
    if (
      turn?.angle === -90 &&
      s > turn.start - 45 &&
      (slow === 1 || s < turn.start - 3) &&
      (actors.some((o) => o.v < 0 && Math.abs(o.s - turn.start - (turn.start - s) * 3) < 23)
        ? (yielding = 90)
        : slow < 1 && yielding-- > 0)
    )
      stop = Math.min(stop, Math.max(s, turn.start - 6))
    if (stop < Infinity) target = Math.min(target, Math.sqrt(Math.max(0, 4 * (stop - s - 0.25))))
    c.steer = Math.max(
      -1,
      Math.min(
        1,
        (Math.atan((turn && s >= turn.start ? turn.k : 0) * a.base) * 180) / 35 / Math.PI +
          (ref.yaw + slope - a.yaw) * 1.4 +
          (lane - r.d) * 0.27,
      ),
    )
    // 아이가 보이고 0.7초 뒤에 밟고, 지나갈 때까지 기다린다.
    const kid = actors.find((o) => o.dash && o.d < 5.6 && o.d > r.d - 2.2 && o.s > s)
    dodge = kid ? dodge + 1 : 0
    if (dodge === 1) met++
    if (dodge > 42) target = 0
    const most = extra?.weather === 'snow' ? 2.6 : 2.9
    const acc = Math.max(-most, Math.min(slow < 1 ? 1.6 : 2.4, (target - a.v) * 5))
    feet(a, c, acc, a.v < 0.35 && (target < 0.1 || stop - s < 1))
    if (dodge > 42) {
      c.throttle = 0
      if (a.v > 0.35) c.brake = 1
      if (license === '1m') c.clutch = 1
    }
    if (a.v > 1) gears.add(c.gear)
    if (a.v < 0.1 && s > track.length && held[2] > 20) {
      c.ignition = 'off'
      c.parkingBrake = true
      if (license === '1a') c.selector = 'P'
      else shift(c, 1)
    }
    step(a, c, track.height, extra && condition(cfg, track, s, t))
    judge(a, c, head)
    peak = Math.max(peak, a.v)
    if (a.v * 3.6 >= 40) fast += a.v / 60
    if (r.events.length)
      throw Error(
        JSON.stringify([r.events[0], r.s, r.d, r.t, a.v, c.blinker, actors.map((o) => [o.s.toFixed(), o.d])]),
      )
  }
  expect(r.done, JSON.stringify([r.s, peak])).toBe(true)
  if (slow === 1) expect(fast).toBeGreaterThan(400)
  if (extra?.dash) expect(met).toBeGreaterThan(0)
  if (license === '1m') expect([1, 2, 3].every((g) => gears.has(g))).toBe(true)
  expect(scoreMarks(marks(r.events), items)).toEqual({ score: 100, disqualified: false })
})
it('도로주행 제한속도 초과와 보호구역 경계', () => {
  const track = roadTrack(data, map, routes[0])
  const cfg = {
    test: 'road',
    mode: 'exam',
    license: '1a',
    voice: false,
    route: 0,
    section: 5,
    inspection: 4,
    seed: 688,
  } as const
  const { state, judge } = roadJudge(track, cfg, items)
  const a = Object.assign(vehicle('1a'), track.at(3000), { rpm: 800 }),
    c = controls()
  c.seatbelt = true
  c.parkingBrake = false
  c.selector = 'D'
  c.blinker = 'left'
  function drive(s: number, v: number) {
    Object.assign(a, track.at(s))
    a.v = v / 3.6
    judge(a, c)
  }
  const seen = (id: string) => state.events.some((e) => e.itemId === 'road_dq_' + id)
  drive(3000, 60)
  expect(seen('speed')).toBe(false)
  drive(3001, 60.1)
  expect(seen('speed')).toBe(true)
  drive(3150, 30)
  expect(seen('zone')).toBe(false)
  drive(3151, 30.1)
  expect(seen('zone')).toBe(true)
})
it('추정 안전 확인은 거울과 분리하며 3초까지 인정', () => {
  const track = roadTrack(data, map, routes[0])
  for (const seconds of [2.99, 3, 3.01]) {
    const cfg = {
      test: 'road',
      mode: 'exam',
      license: '1a',
      voice: false,
      route: 0,
      section: 0,
      inspection: 4,
      seed: 688,
    } as const
    const { state, judge } = roadJudge(track, cfg, items)
    const a = Object.assign(vehicle('1a'), track.at(240, 1.76), { rpm: 800, v: 2 }),
      c = controls()
    c.seatbelt = true
    c.parkingBrake = false
    c.selector = 'D'
    c.blinker = 'right'
    c.gaze.mirror = 'right'
    judge(a, c, { right: 1 / 60 - seconds, left: -Infinity })
    expect(state.events.some((e) => e.itemId === 'road_29')).toBe(seconds > 3)
  }
})

function cruise(license: '1a' | '1m', kmh: number) {
  const track = roadTrack(data, map, routes[0])
  const cfg = {
    test: 'road', mode: 'exam', license, voice: false, route: 0, section: 5, inspection: 4, seed: 688,
  } as const
  const { state, judge } = roadJudge(track, cfg, items)
  const a = Object.assign(vehicle(license), track.at(2950), { rpm: 1500, v: kmh / 3.6 }),
    c = controls()
  Object.assign(c, { seatbelt: true, parkingBrake: false, ignition: 'on', selector: 'D', blinker: 'left' })
  if (license === '1m') c.gear = 1
  judge(a, c)
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      step(a, c, track.height)
      judge(a, c)
    }
  }
  return { a, c, run, judge, has: (id: string) => state.events.some((e) => e.itemId === 'road_' + id) }
}
it.each([
  ['1a', 56],
  ['1a', 59],
  ['1m', 28],
] as const)('%s 시속 %ikm에서 가속만 떼면 급브레이크가 아니다', (license, kmh) => {
  const { a, run, has } = cruise(license, kmh)
  run(120)
  expect(a.v * 3.6).toBeLessThan(kmh - 5)
  expect(has('21')).toBe(false)
  expect(has('dq_ability')).toBe(false)
})
it.each([
  [0.2, false],
  [0.8, true],
])('제동 %f에서 급브레이크 판정 %s', (brake, expected) => {
  const { c, run, has } = cruise('1a', 45)
  c.brake = brake
  run(60)
  expect(has('21')).toBe(expected)
})
it('실전 지시에는 정답이 없고 길 안내는 남는다', () => {
  const track = roadTrack(data, map, routes[0])
  const cfg = {
    test: 'road', mode: 'exam', license: '1a', voice: false, route: 0, section: -1, inspection: 4, seed: 688,
  } as const
  const { state, judge } = roadJudge(track, cfg, items)
  const a = Object.assign(vehicle('1a'), { rpm: 800, v: 5 }),
    c = controls()
  c.seatbelt = true
  const orders = new Set<string>(),
    hints = new Set<string>()
  for (let s = 0; s < track.length; s += 0.5) {
    Object.assign(a, track.at(s))
    judge(a, c)
    orders.add(state.order)
    hints.add(state.hint)
  }
  expect([...hints].join()).toMatch(/일시정지/)
  expect([...orders].join()).not.toMatch(/일시정지|주의|적색|보호구역|제한|양보|주차브레이크|신호를/)
  expect([...orders].join()).toMatch(/300m 앞 좌회전|300m 앞 우회전/)
})
it.each([
  [1, 120, false],
  [1, 121, true],
  ['N', 1, true],
] as const)('수동 정지 중 제동 해제: 기어 %s, %i틱 → 감점 %s', (gear, ticks, expected) => {
  const { a, c, run, has } = cruise('1m', 20)
  Object.assign(c, { clutch: 1, gear, brake: 0.3 })
  a.v = 0
  run(30)
  expect(has('20')).toBe(false)
  c.brake = 0
  run(ticks)
  expect(has('20')).toBe(expected)
})
it('10초 넘게 중립으로 기다린 뒤 기어를 넣어도 감점하지 않는다', () => {
  const { a, c, run, has } = cruise('1m', 20)
  Object.assign(c, { clutch: 1, gear: 'N', brake: 0.3 })
  a.v = 0
  run(900)
  c.gear = 1
  run(599)
  expect(has('04')).toBe(false)
  run(1)
  expect(has('04')).toBe(true)
})
function keys(license: '1a' | '1m', kmh: number, code: 'KeyS' | 'KeyZ', clutch: boolean) {
  const { a, has, judge } = cruise(license, kmh)
  const k = keyboard(license === '1m')
  Object.assign(k.c, { seatbelt: true, parkingBrake: false, ignition: 'on', selector: 'D', blinker: 'left' })
  if (license === '1m') k.c.gear = kmh > 30 ? 3 : 2
  k.press(code, a)
  if (clutch) k.press('Space', a)
  let ticks = 0
  const from = a.x
  while (a.v > 0.01 && ticks < 900) {
    k.update(a.v)
    step(a, k.c, () => 0)
    judge(a, k.c)
    ticks++
  }
  return { hard: has('21'), seconds: ticks / 60, distance: Math.abs(a.x - from) }
}
it.each([
  ['1a', 20, false],
  ['1a', 50, false],
  ['1a', 60, false],
  ['1m', 20, true],
  ['1m', 50, true],
] as const)('S를 계속 눌러도 부드럽게 멈춘다: %s 시속 %ikm', (license, kmh, clutch) => {
  const { hard, seconds } = keys(license, kmh, 'KeyS', clutch)
  expect(hard).toBe(false)
  expect(seconds).toBeLessThan(kmh > 30 ? 8 : 4)
})
it.each([
  ['1a', false],
  ['1m', true],
] as const)('Z는 돌발 기준 2초 안에 멈추는 급제동이다: %s', (license, clutch) => {
  const { hard, seconds } = keys(license, 20, 'KeyZ', clutch)
  expect(hard).toBe(true)
  expect(seconds).toBeLessThan(1.5)
})
