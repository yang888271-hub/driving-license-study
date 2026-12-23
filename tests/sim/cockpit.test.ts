import { describe, it, expect } from 'vitest'
import { keyboard } from '../../src/sim/input/keyboard'
import { vehicle, controls } from '../../src/sim/core/vehicle'
import { tutorial } from '../../src/sim/core/tutorial'

describe('시선 판정', () => {
  it('거울은 같은 방향을 연속 18틱 동안 확인해야 한다', () => {
    const k = keyboard(true)
    k.lookMirror('left')
    for (let i = 0; i < 17; i++) k.update(0)
    expect(k.checks.mirror.left).toBe(-Infinity)
    k.lookMirror('right')
    for (let i = 0; i < 17; i++) k.update(0)
    expect(k.checks.mirror.right).toBe(-Infinity)
    k.update(0)
    expect(k.checks.mirror.right).toBeCloseTo(35 / 60)
    expect(k.checks.head.right).toBe(-Infinity)
    k.clear()
    k.update(0)
    expect(k.c.gaze.mirror).toBeNull()
  })
  it('고개 40도 경계와 0.3초 복귀', () => {
    const k = keyboard(true)
    k.drag.look = true
    k.c.gaze.yaw = -39.99
    k.update(0)
    expect(k.checks.head.left).toBe(-Infinity)
    k.c.gaze.yaw = -40
    k.c.gaze.pitch = 30
    k.update(0)
    expect(k.checks.head.left).toBeCloseTo(2 / 60)
    k.drag.look = false
    for (let i = 0; i < 17; i++) k.update(0)
    expect(k.c.gaze.yaw).toBeLessThan(0)
    k.update(0)
    expect(Math.abs(k.c.gaze.yaw)).toBe(0)
    expect(k.c.gaze.pitch).toBe(0)
  })
  it('Shift와 방향키를 같이 누르면 거울 기록과 분리한다', () => {
    const k = keyboard(false),
      a = vehicle('1a')
    k.press('ShiftLeft', a)
    k.press('ArrowRight', a)
    for (let i = 0; i < 24; i++) k.update(0)
    expect(k.checks.head.right).toBeCloseTo(0.4)
    expect(k.checks.mirror.right).toBe(-Infinity)
  })
})
describe('동시 조작', () => {
  it('클러치와 제동을 독립적으로 유지하고 취소한다', () => {
    const k = keyboard(true)
    k.pedalTouch('clutch', 1)
    k.pedalTouch('brake', 0.65)
    k.press('KeyR', vehicle('1m'))
    k.update(0)
    expect(k.c.gear).toBe('R')
    expect(k.c.brake).toBe(0.65)
    k.pedalTouch('brake')
    expect(k.c.brake).toBe(0)
    expect(k.c.clutch).toBe(1)
    k.pedalTouch('clutch')
    for (let i = 0; i < 72; i++) k.update(0)
    expect(k.c.clutch).toBeCloseTo(0)
  })
  it('핸들은 5km/h부터 복귀한다', () => {
    const k = keyboard(true)
    k.c.steer = 0.5
    k.update(4.99 / 3.6)
    expect(k.c.steer).toBe(0.5)
    k.update(5 / 3.6)
    expect(k.c.steer).toBeLessThan(0.5)
  })
  it('장치 전환과 자동 차량 수동키 무시', () => {
    const k = keyboard(false),
      a = vehicle('2a')
    for (const code of ['KeyQ', 'KeyE', 'KeyT', 'KeyH', 'KeyF', 'KeyF', 'Space', 'KeyC', 'Digit2'])
      k.press(code, a)
    k.update(0)
    expect(k.c).toMatchObject({
      headlight: 'high',
      wiper: true,
      hazard: true,
      blinker: 'right',
      clutch: 0,
      gear: 'N',
    })
    k.press('KeyE', a)
    k.press('KeyF', a)
    expect(k.c).toMatchObject({ headlight: 'off', blinker: 'off' })
  })
})
it.each(['1m', '1a', '2a'] as const)('조작 익히기 %s: 순서와 정지 시간', (id) => {
  const a = vehicle(id),
    c = controls(),
    lesson = tutorial()
  const tick = () => lesson.advance(a, c)
  a.rpm = 800
  tick()
  expect(lesson.stage).toBe(0)
  c.seatbelt = true
  tick()
  tick()
  c.gear = 1
  c.selector = 'D'
  c.parkingBrake = false
  a.v = 0.5
  tick()
  a.v = 0
  c.clutch = c.brake = 1
  for (let i = 0; i < 11; i++) tick()
  expect(lesson.stage).toBe(3)
  tick()
  c.steer = 0.4
  tick()
  expect(lesson.stage).toBe(5)
  c.blinker = 'right'
  tick()
  expect(lesson.stage).toBe(6)
})
