import { it, expect } from 'vitest'
import data from '../../public/data/sim/skill_course_01.json'
import city from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import { roadTrack, signal } from '../../src/sim/core/track'
import { traffic } from '../../src/sim/traffic/city'
it('600초 동안 앞차 간격과 신호 준수', () => {
  const track = roadTrack(data, city, routes[0])
  const sim = traffic(
    track,
    {
      test: 'road',
      mode: 'free',
      license: '1a',
      voice: false,
      route: 0,
      section: -1,
      inspection: 4,
      seed: 12,
    },
    0,
  )
  let gap = Infinity,
    red = 0,
    longest = 0,
    idle = 0
  for (let i = 0; i < 36000; i++) {
    const t = i / 60
    const before = sim.cars.map((c) => c.s)
    sim.update(Math.min(800, t * 5), 0, t, 5)
    idle = sim.cars.every((c) => !c.v) ? idle + 1 : 0
    longest = Math.max(longest, idle)
    for (const [j, c] of sim.cars.entries()) {
      for (const other of sim.cars)
        if (c !== other && c.d === other.d) gap = Math.min(gap, Math.abs(c.s - other.s))
      if (c.v > 0 && before[j] < 620 && c.s >= 620 && c.s - before[j] < 1 && signal(t, 0)) red++
    }
  }
  expect(longest).toBeLessThan(60 * 25)
  expect(gap).toBeGreaterThan(4)
  expect(red).toBe(0)
})

it.each(routes.map((r, i) => [r.name, i] as const))('%s 노선: 신호 없는 교차로에서 차끼리 겹치지 않는다', (_, route) => {
  const track = roadTrack(data, city, routes[route]),
    { crossing } = routes[route]
  const sim = traffic(
    track,
    { test: 'road', mode: 'free', license: '1a', voice: false, route, section: 0, inspection: 4, seed: 5 },
    3,
  )
  // 내 차는 정지선 앞에 5분 서 있고, 그동안 가로지르는 차와 곧게 가는 차를 본다.
  let passed = 0,
    clash = 0
  for (let i = 0; i < 18000; i++) {
    sim.update(crossing - 5, 0, i / 60, 0)
    const cross = sim.env.actors.filter((o) => o.cross)
    passed += cross.some((o) => Math.abs(o.d) < 0.1) ? 1 : 0
    for (const o of cross)
      for (const c of sim.cars) if (Math.abs(o.s - c.s) < 3 && Math.abs(o.d - c.d) < 3) clash++
  }
  expect(passed).toBeGreaterThan(0)
  expect(clash).toBe(0)
})
