import { cockpitLayout, shiftSlot } from '../../src/sim/render/cockpitLayout'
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
    for (const code of ['KeyQ', 'KeyE', 'KeyT', 'KeyH', 'KeyF', 'KeyF', 'Space', 'KeyC', 'Digit2']) k.press(code, a)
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

describe('시험 차량 운전석', () => {
  it('화물차는 눈이 높고 앞쪽에 앉으며 더 큰 핸들과 높은 변속기를 사용한다', () => {
    const truck = cockpitLayout(false)
    const sedan = cockpitLayout(true)
    expect(truck.eye).toBeGreaterThan(sedan.eye)
    expect(truck.setback).toBeLessThan(sedan.setback)
    expect(truck.wheelRadius).toBeGreaterThan(sedan.wheelRadius)
    expect(truck.lever[1]).toBeGreaterThan(sedan.lever[1])
    expect(truck.lever[2]).toBeLessThan(sedan.lever[2])
  })

  it('수동 레버의 좌우와 앞뒤가 기어 패턴에 맞는다', () => {
    const gears = [1, 3, 5, 'N', 2, 4, 'R'] as const
    expect(
      gears.map((gear) => {
        const { across, forward } = shiftSlot(true, { gear, selector: 'P' })
        return [across, forward]
      }),
    ).toEqual([
      [-1, 1],
      [0, 1],
      [1, 1],
      [0, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
    ])
  })

  it('자동 레버는 P부터 D까지 일직선으로 뒤로 이동한다', () => {
    const positions = (['P', 'R', 'N', 'D'] as const).map((selector) => shiftSlot(false, { selector, gear: 'N' }))
    expect(positions.map((p) => p.across)).toEqual([0, 0, 0, 0])
    expect(positions.map((p) => p.forward)).toEqual([1, 1 / 3, -1 / 3, -1])
  })
})
