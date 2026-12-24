import { it, expect } from 'vitest'
import routes from '../../public/data/sim/road_routes.json'
import { roadJudge, roadKinds } from '../../src/sim/judge/road'
import { scoreMarks } from '../../src/lib/marks'
import { marks } from '../../src/sim/judge/events'
import { tunnelDepth, type Config } from '../../src/sim/core/track'
import { drive, items, tracks } from './pilot'
import { keyboard } from '../../src/sim/input/keyboard'
import { vehicle, controls, step } from '../../src/sim/core/vehicle'
it('자동 32 · 추정 22 · 제외 3', () => {
  expect(Object.keys(roadKinds).sort()).toEqual(items.map((i) => i.id).sort())
  expect(['자동', '추정', '제외'].map((k) => Object.values(roadKinds).filter((v) => v === k).length)).toEqual(
    [32, 22, 3],
  )
})
// 노선마다 자동·수동, 그리고 돌발 상황 조합이 다른 주행 번호로 달린다.
type Drive = { name: string; cfg: Partial<Config>; note: string }
const drives: Drive[] = routes.flatMap((route, i) =>
  (['1a', '1m', '2a', '2m'] as const).flatMap((license) =>
    [688, 3, 41].map((seed) => ({ name: route.name, cfg: { route: i, license, seed }, note: license + ' ' + seed })),
  ),
)
// 아이를 피해 끝까지 밟아 서거나, 눈길을 절반 속도로 달려도 감점이 없어야 한다.
for (const [route, license] of [[0, '1a'], [1, '1m'], [2, '1a'], [3, '1m']] as const)
  drives.push({ name: routes[route].name, cfg: { route, license, dash: true }, note: '뛰어나온 아이' })
drives.push({ name: 'A', cfg: { weather: 'snow', dash: true }, note: '눈길' })
drives.push({ name: 'B', cfg: { route: 1, weather: 'sunset', license: '1m' }, note: '노을 수동' })
drives.push({ name: 'C', cfg: { route: 2, weather: 'fog', wind: true, load: true, flat: true }, note: '안개·바람·짐·타이어' })
it.each(drives)('$name 노선 $note · 100점', ({ cfg }) => {
  const { state: r, fast, met, gears, v, c, actors } = drive(cfg)
  const last = [r.events[0], r.s, r.d, r.t, v, c.blinker, r.hint, actors.map((o) => [o.kind, Math.round(o.s - r.s), o.d, o.v])]
  expect(r.events, JSON.stringify(last)).toEqual([])
  expect(r.done, JSON.stringify(last)).toBe(true)
  if (!cfg.weather) expect(fast).toBeGreaterThan(400)
  if (cfg.dash) expect(met).toBeGreaterThan(0)
  if ((cfg.license === '1m' || cfg.license === '2m') && !cfg.weather) expect([1, 2, 3].every((g) => gears.has(g))).toBe(true)
  expect(scoreMarks(marks(r.events), items)).toEqual({ score: 100, disqualified: false })
})
it('노선은 별표 25의 조건을 갖추고 서로 다르다', () => {
  for (const track of tracks) {
    const { signals, lanes, zone, events, crossing, practice } = track.city!
    expect(track.length).toBeGreaterThanOrEqual(5000)
    expect(signals.length).toBeGreaterThanOrEqual(4)
    expect(lanes.length).toBeGreaterThanOrEqual(2)
    expect(practice).toHaveLength(8)
    expect(track.turns.filter((q) => q.angle === -180)).toHaveLength(1)
    for (const angle of [90, -90]) expect(track.turns.some((q) => q.angle === angle)).toBe(true)
    // 우회전은 오른쪽 차로, 좌회전과 유턴은 왼쪽 차로에서 시작한다.
    for (const q of track.turns) {
      const lane = lanes.findLast(([, by]) => by <= q.start - 30)?.[2] ?? 0
      expect([track.route!.name, q.start, lane]).toEqual([track.route!.name, q.start, q.k > 0 ? 1 : 0])
    }
    // 긴급차·끼어들기·앞차 급정거는 왼쪽 차로로 달리는 곳에 있다.
    for (const u of events) expect(lanes.findLast(([from]) => from < u + 55)?.[2] ?? 0).toBe(0)
    for (const [from, by] of lanes) {
      expect(by - from).toBeGreaterThanOrEqual(120)
      const clash = [
        ...[...signals, crossing].filter((u) => by > u - 32 && from < u + 14),
        ...track.vans!.filter((u) => by > u - 40 && from < u + 40),
        ...events.filter((u) => by > u - 85 && from < u + 55),
      ]
      expect([track.route!.name, from, clash]).toEqual([track.route!.name, from, []])
    }
    for (const u of [...signals, crossing, ...events, ...zone])
      for (const q of track.turns) expect([u, q.start, u < q.start - 20 || u > q.end + 20]).toEqual([u, q.start, true])
  }
  const shape = (i: number) => tracks[i].turns.map((q) => q.angle).join()
  expect(new Set(tracks.map((_, i) => shape(i))).size).toBe(4)
  for (const track of tracks) {
    const [t0, t1] = track.city!.tunnel
    expect(t1 - t0).toBeGreaterThanOrEqual(120)
    expect(tunnelDepth(track, t0 - 20)).toBe(0)
    expect(tunnelDepth(track, (t0 + t1) / 2)).toBe(1)
    expect(tunnelDepth(track, t1 + 20)).toBe(0)
    for (const q of track.turns) expect(t1 < q.start - 20 || t0 > q.end + 20).toBe(true)
    for (const u of [...track.city!.signals, track.city!.crossing])
      expect(t1 < u - 35 || t0 > u + 20).toBe(true)
  }
})
it('도로주행 제한속도 초과와 보호구역 경계', () => {
  const track = tracks[0]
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
  const track = tracks[0]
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
  const track = tracks[0]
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
  const track = tracks[0]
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
