import { describe, expect, it } from 'vitest'
import { fixedLoop } from '../../src/sim/core/loop'
import { hill, step, vehicle, wheelRPM, type Vehicle } from '../../src/sim/core/vehicle'
import { keyboard } from '../../src/sim/input/keyboard'

function setup(x = 0, license: Vehicle['license'] = '1m') {
  const a = vehicle(license, x)
  const k = keyboard(license === '1m')
  const press = (key: string) => k.press(key, a)
  const tick = () => {
    k.update(a.v)
    step(a, k.c, hill)
    if (k.c.ignition === 'start') k.c.ignition = 'on'
  }
  const run = (n: number) => {
    for (let i = 0; i < n; i++) tick()
  }
  press('KeyI')
  press('Space')
  run(10)
  if (license === '1m') press('Digit1')
  press('KeyP')
  return { a, k, press, tick, run }
}

describe('수동 시험차', () => {
  it('반클러치 출발 후 1단 공회전', () => {
    const { a, k, press, run } = setup()
    k.release('Space')
    run(36)
    press('KeyC')
    run(30)
    expect(a.v).toBeGreaterThan(0.5)
    press('KeyC')
    run(240)
    expect(a.v * 3.6).toBeCloseTo(5.7, 1)
    expect(wheelRPM(28.7 / 3.6, 1)).toBeCloseTo(4000, -1)
  })
  it('통상 속도로 놓아도 평지 출발 가능', () => {
    const { a, k, run } = setup()
    k.release('Space')
    run(180)
    expect(a.rpm).toBeGreaterThan(750)
  })
  it('급결합 시 정지, 재시동과 변속에는 클러치 필요', () => {
    const { a, press, run, k } = setup()
    press('KeyX')
    run(30)
    expect(a.stalled).toBe(true)
    expect(press('Digit2')).toBe('grind')
    expect(k.c.gear).toBe(1)
    press('KeyI')
    run(1)
    expect(a.rpm).toBe(0)
    press('Space')
    run(10)
    press('KeyI')
    run(1)
    expect(a.rpm).toBe(800)
    press('KeyR')
    k.release('Space')
    run(180)
    expect(a.v).toBeLessThan(-1)
  })
  it.each([0.45, 0.5, 0.55])('클러치 %f 위치에서 경사 정지 유지', (clutch) => {
    const { a, k } = setup(36)
    k.c.clutch = clutch
    for (let i = 0; i < 600; i++) step(a, k.c, hill)
    expect(a.x).toBeCloseTo(36, 5)
    expect(a.stalled).toBe(false)
  })
  it('12% 경사에서 밀림, 반클러치 유지, 가속 출발', () => {
    const { a, k, press, run } = setup(36)
    run(60)
    expect(a.x).toBeLessThan(35.5)
    press('KeyP')
    run(15)
    k.release('Space')
    run(36)
    press('KeyC')
    press('KeyP')
    const start = a.x
    run(600)
    expect(a.x).toBeCloseTo(start, 4)
    press('KeyW')
    press('KeyC')
    run(180)
    expect(a.v).toBeGreaterThan(2)
  })
  it.each(['1a', '2a'] as const)('%s D 크리프와 시동 제한', (license) => {
    const { a, press, run } = setup(0, license)
    for (let i = 0; i < 3; i++) press('BracketRight')
    run(300)
    expect(a.v * 3.6).toBeCloseTo(6, 0)
    press('KeyI')
    run(1)
    press('KeyI')
    run(1)
    expect(a.rpm).toBe(0)
  })
  it('30fps와 144fps에서 같은 입력에 같은 궤적', () => {
    function drive(fps: number) {
      const { a, k, tick, press } = setup()
      k.release('Space')
      press('KeyD')
      const frame = fixedLoop(tick)
      for (let i = 0; i < fps * 4; i++) frame(1 / fps)
      expect(a.yaw).toBeGreaterThan(0)
      return a
    }
    expect(drive(30)).toEqual(drive(144))
  })
  it('느린 프레임은 5회까지만 계산', () => {
    let n = 0
    const frame = fixedLoop(() => n++)
    frame(1)
    frame(1 / 60)
    expect(n).toBe(6)
  })
})
it.each([0, 0.1, 0.3])('클러치를 평소 속도로 놓으면 급출발이 아니다 (가속 %f)', (throttle) => {
  const { a, k, run } = setup()
  k.release('Space')
  let fastest = 0
  for (let i = 0; i < 180; i++) {
    const before = a.v
    k.pedalTouch('throttle', throttle)
    run(1)
    fastest = Math.max(fastest, (a.v - before) * 60)
  }
  expect(a.rpm).toBeGreaterThan(450)
  expect(a.v).toBeGreaterThan(1.4)
  expect(fastest).toBeLessThan(3)
})
it('S만 눌러도 자동변속기가 12% 내리막에서 멈춰 선다', () => {
  const { a, press, run } = setup(0, '1a')
  for (let i = 0; i < 3; i++) press('BracketRight')
  run(300)
  const k = keyboard(false)
  Object.assign(k.c, { ignition: 'on', selector: 'D', parkingBrake: false })
  k.press('KeyS', a)
  for (let i = 0; i < 300; i++) {
    k.update(a.v)
    step(a, k.c, (x) => -0.12 * x)
  }
  expect(a.v).toBe(0)
  k.release('KeyS')
  for (let i = 0; i < 30; i++) k.update(a.v)
  expect(k.c.brake).toBe(0)
})
