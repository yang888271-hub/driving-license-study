import { expect, it } from 'vitest'
import data from '../../public/data/sim/skill_course_01.json'
import data2 from '../../public/data/sim/skill_course_02.json'
import data3 from '../../public/data/sim/skill_course_03.json'
import criteria from '../../public/data/skill_test.json'
import { skillTrack, type Layout } from '../../src/sim/core/track'
import { vehicle, controls, step } from '../../src/sim/core/vehicle'
import { marks } from '../../src/sim/judge/events'
import { skillJudge, skillKinds, rollback } from '../../src/sim/judge/skill'
import { scoreMarks } from '../../src/lib/marks'
import type { TestItem } from '../../src/lib/types'

const items = criteria.items as TestItem[],
  courses: Layout[] = [data, data2, data3],
  track = skillTrack(data)
const config = {
  test: 'skill',
  mode: 'exam',
  license: '1m',
  seed: 5,
  section: -1,
  route: 0,
  voice: false,
  inspection: 4,
} as const
it.each(courses.map((c) => [c.name, c] as const))('%s 규격과 분류', (_, layout) => {
  const tr = skillTrack(layout)
  expect(tr.length).toBeGreaterThan(300)
  expect(layout.accel[1] - layout.accel[0]).toBe(40)
  expect(layout.slope.up).toBeGreaterThanOrEqual(0.1)
  expect(layout.slope.up).toBeLessThanOrEqual(0.125)
  const crest = tr.at(layout.slope.start + 13)
  expect(tr.height(crest.x, crest.y)).toBeCloseTo(1.2)
  expect(layout.parking.length).toBeGreaterThanOrEqual(4.8)
  expect(layout.roadWidth).toBeGreaterThanOrEqual(7)
  expect(Object.keys(skillKinds).sort()).toEqual(items.map((i) => i.id).sort())
})
it.each([
  [0.49, null],
  [0.5, 'slope'],
  [0.999, 'slope'],
  [1, 'dq_slope1m'],
] as const)('경사로 %f', (v, k) => expect(rollback(v)).toBe(k))
const manualRuns = courses.flatMap((layout, route) =>
  (['1m', '2m'] as const).map(license => ({ name: layout.name, layout, route, license })),
)
it.each(manualRuns)('$name $license 수동 모범 주행 100점', ({ layout, route, license }) => {
  const tr = skillTrack(layout)
  const { state: r, judge } = skillJudge(tr, { ...config, route, license }, items)
  const a = vehicle(license),
    c = controls()
  c.ignition = 'start'
  c.seatbelt = true
  c.clutch = 1
  const tick = () => {
    step(a, c, tr.height)
    judge(a, c)
    c.ignition = 'on'
  }
  for (let i = 0; i < 30 && !r.hint.includes('출발'); i++) {
    c.wiper = true
    c.blinker = 'right'
    c.gear = 1
    c.headlight = i % 2 ? 'low' : 'high'
    tick()
  }
  c.parkingBrake = false
  c.blinker = 'left'
  let slopeHeld = 0,
    parkHeld = 0,
    phase = 0,
    travel = 0
  const radius = a.base / Math.tan((35 * Math.PI) / 180),
    center = layout.parking.center,
    roadYaw = tr.at(center).yaw,
    [a0, a1] = layout.accel
  for (let i = 0; i < 32000 && !r.done; i++) {
    const { s } = r
    const turn = tr.turns.find((q) => s < q.end)
    const stop = s > tr.stop[0] - 2 && s < tr.stop[0] + 3 && slopeHeld < 200
    if (stop && Math.abs(a.v) < 0.1) slopeHeld++
    let brake =
      stop ||
      s > tr.length + 0.1 ||
      (s > tr.cross - 5.8 && s < tr.cross - 4 && r.red) ||
      r.hint.startsWith('돌발') ||
      r.hint === '비상등을 켜세요'
    c.hazard = r.hint === '비상등을 켜세요'
    c.blinker = s > tr.length - 30 ? 'right' : turn && turn.k > 0 ? 'right' : 'left'
    const ref = tr.at(s)
    c.steer =
      (Math.atan((turn && s >= turn.start ? turn.k : 0) * a.base) * 180) / 35 / Math.PI +
      (ref.yaw - a.yaw) * 1.2 -
      r.d * 0.18
    c.gear = s > a0 + 2 && s < a1 - 8 ? 2 : 1
    c.throttle = s > a0 + 2 && s < a1 - 10 ? 0.32 : 0
    if (s >= center + radius - 0.12 && phase === 0) phase = 1
    if (phase && phase < 6) {
      c.steer = 0
      if (phase === 1) {
        brake = true
        if (!a.v) {
          phase = 2
          travel = 0
        }
      } else if (phase === 2 || phase === 3) {
        c.gear = 'R'
        c.steer = travel < (Math.PI / 2) * radius ? 1 : 0
        if (r.d > 5.82) phase = 3
        if (phase === 3) {
          brake = true
          if (!a.v) {
            c.parkingBrake = true
            if (++parkHeld >= 40) {
              phase = 4
              travel = 0
            }
          }
        }
      } else {
        c.parkingBrake = false
        c.steer = r.d <= radius ? 1 : 0
        const diff = Math.atan2(Math.sin(a.yaw - roadYaw), Math.cos(a.yaw - roadYaw))
        if (diff >= -0.004) {
          phase = 6
          c.steer = 0
        }
      }
    }
    c.brake = brake ? 1 : 0
    c.clutch = brake ? 1 : Math.max(0, c.clutch - 1 / 72)
    tick()
    travel += Math.abs(a.v) / 60
    if (r.events.length) throw Error(JSON.stringify({ course: layout.name, r, a, c, phase }))
  }
  expect(r.done, JSON.stringify({ course: layout.name, r, a, phase })).toBe(true)
  expect(scoreMarks(marks(r.events), items)).toEqual({ score: 100, disqualified: false })
})

function exercise(section: number, seed = 5) {
  const cfg = { ...config, section, seed }
  const { state, judge } = skillJudge(track, cfg, items)
  const a = Object.assign(vehicle('1m'), track.at(track.sections[section].start), { rpm: 800 })
  const c = controls()
  c.seatbelt = true
  c.ignition = 'on'
  c.blinker = 'left'
  function tick(n = 1) {
    for (let i = 0; i < n; i++) judge(a, c)
  }
  function move(s: number, d = 0) {
    a.v = 1
    for (let u = state.s + 1; u < s; u++) {
      Object.assign(a, track.at(u, d))
      tick()
    }
    Object.assign(a, track.at(s, d))
    tick()
  }
  const has = (key: string) => state.events.filter((e) => e.itemId === 'skill_' + key).length
  return { a, c, tick, move, state, has }
}
it('4가지 조작 지시의 10초 제한', () => {
  const tested = new Set()
  for (let seed = 0; seed < 10; seed++) {
    const { tick, has, state } = exercise(0, seed)
    tick(600)
    expect(state.events).toHaveLength(0)
    tick(1)
    expect(state.events).toHaveLength(1)
    tick(1200)
    for (const k of ['gear', 'light', 'signal_op', 'wiper']) if (has(k)) tested.add(k)
  }
  expect(tested.size).toBe(4)
})
it('차선 접촉과 연석 접촉 구분', () => {
  const { has, move } = exercise(2)
  move(64, 0.629)
  expect(has('lane')).toBe(0)
  move(65, 0.631)
  expect(has('lane')).toBe(1)
  move(66, 1.069)
  expect(has('dq_accident')).toBe(0)
  move(67, 1.071)
  expect(has('dq_accident')).toBe(1)
})
it('출발 지시 후 30초와 안전띠', () => {
  const { tick, has, c } = exercise(1)
  tick(1800)
  expect(has('dq_start30')).toBe(0)
  c.seatbelt = false
  tick(1)
  expect(has('dq_start30')).toBe(1)
  expect(has('dq_belt')).toBe(1)
})
it('시동 꺼짐과 과회전은 유지되는 동안 중복 감점하지 않는다', () => {
  const { a, tick, has } = exercise(2)
  a.rpm = 3999
  tick()
  expect(has('engine')).toBe(0)
  a.rpm = 4000
  tick(180)
  expect(has('engine')).toBe(1)
  a.rpm = 0
  a.stalled = true
  tick(180)
  expect(has('engine')).toBe(2)
  a.rpm = 4000
  a.stalled = false
  tick()
  expect(has('engine')).toBe(3)
})
it('속도 제한과 5초 단위 시간 초과', () => {
  const { a, tick, has } = exercise(6)
  a.v = 20 / 3.6
  tick()
  expect(has('time')).toBe(0)
  a.v = 20.01 / 3.6
  tick(180)
  expect(has('time')).toBe(1)
  a.v = 0
  tick(Math.floor((track.limit + 5) * 60) - 181)
  expect(has('time')).toBe(1)
  tick(1)
  expect(has('time')).toBe(2)
})
it.each([179, 180])('경사로 정지 %i틱', (n) => {
  const { move, a, tick, has } = exercise(1)
  move(23)
  a.v = 0
  tick(n)
  move(24)
  expect(has('dq_skip')).toBe(n < 180 ? 1 : 0)
})
it('경사로 정지 후 30초 경과', () => {
  const { a, move, tick, has } = exercise(1)
  move(23)
  a.v = 0
  tick(1811)
  expect(has('dq_slope1m')).toBe(0)
  tick()
  expect(has('dq_slope1m')).toBe(1)
})
it('회전 전 지시등과 종료 신호', () => {
  const left = exercise(2)
  left.c.blinker = 'right'
  left.move(79.99)
  expect(left.has('turn')).toBe(0)
  left.move(80)
  expect(left.has('turn')).toBe(1)
  const end = exercise(6)
  end.move(track.length - 0.1)
  expect(end.has('blinker')).toBe(0)
  end.move(track.length)
  expect(end.has('blinker')).toBe(1)
})
it.each([20, 20.01])('가속 최고속도와 변속 %f', (v) => {
  const { c, a, move, tick, has } = exercise(5)
  c.gear = 1
  move(285)
  if (v > 20) c.gear = 2
  a.v = v / 3.6
  tick()
  move(323)
  expect(has('accel')).toBe(v > 20 ? 0 : 1)
  expect(has('dq_skip')).toBe(v > 20 ? 0 : 1)
})
it('주차 120초마다 감점하고 확인선을 건너뛰면 실격', () => {
  const { a, move, tick, has } = exercise(4)
  move(240)
  a.v = 0
  tick(7199)
  expect(has('park')).toBe(0)
  tick(2)
  expect(has('park')).toBe(1)
  tick(7200)
  expect(has('park')).toBe(2)
  move(255)
  expect(has('dq_skip')).toBe(1)
})
it('적색 진입과 정지선 정지', () => {
  const { move, has, state } = exercise(3)
  move(track.cross - 3.85)
  expect(state.red).toBe(true)
  expect(has('dq_redlight')).toBe(0)
  move(track.cross - 3.83)
  expect(has('dq_redlight')).toBe(1)
})
it('돌발 2초 내 정지', () => {
  const { move, has, state, tick } = exercise(2, 1)
  move(66)
  expect(state.hint).toContain('돌발')
  tick(120)
  expect(has('sudden')).toBe(0)
  tick(1)
  expect(has('sudden')).toBe(1)
})
it('녹색 진행 가능 20초간 정지', () => {
  const { move, a, has, tick, state } = exercise(3)
  move(track.cross - 5)
  a.v = 0
  while (state.red) tick()
  tick(1198)
  expect(has('cross')).toBe(0)
  tick(1)
  expect(has('cross')).toBe(1)
})
it('실전 지시는 돌발만 알리고 대처 방법은 말하지 않는다', () => {
  const { move, a, state, tick } = exercise(2, 1)
  move(66)
  expect(state.order).toBe('돌발!')
  a.v = 0
  tick(13)
  expect(state.hint).toBe('비상등을 켜세요')
  expect(state.order).toBe('돌발!')
  const slope = exercise(1)
  slope.move(22)
  expect(slope.state.hint).toContain('3초')
  expect(slope.state.order).toBe('경사로 구간입니다')
})
it('바퀴는 연석 안에 있어도 차 앞 모서리가 표지 기둥에 닿으면 사고로 본다', () => {
  const pole = track.posts[0]
  const crash = (yaw: number) => {
    const { state, judge } = skillJudge(track, { ...config, section: 0 }, items)
    const a = Object.assign(vehicle('1m'), { rpm: 800 }),
      c = { ...controls(), seatbelt: true, ignition: 'on' as const, blinker: 'left' as const }
    for (let s = 0; s < pole.s; s += 0.1) {
      Object.assign(a, track.at(s, -0.82))
      a.yaw += yaw
      for (let i = 0; i < 40; i++) judge(a, c)
    }
    return state.events.filter((e) => e.itemId === 'skill_dq_accident').map((e) => e.value)
  }
  expect(crash(0)).toEqual([])
  expect(crash(0.9)).toEqual([pole.name + ' 충돌'])
})
