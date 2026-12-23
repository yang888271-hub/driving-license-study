import { afterEach, expect, it, vi } from 'vitest'
import { controls } from '../../src/sim/core/vehicle'
import { detect, normalize, readPad } from '../../src/sim/input/gamepad'
import { quality } from '../../src/sim/render/quality'

it('반전 페달과 핸들 축을 분리하고 중립 떨림을 걸러낸다', () => {
  const rest = [0, 1, 0, 0]
  expect(detect(rest, [0.02, 1, 0, 0])).toBeUndefined()
  const brake = detect(rest, [0.01, -1, 0, 0])!
  expect(brake.index).toBe(1)
  expect(normalize(brake, 0, false)).toBe(0.5)
  expect(normalize(brake, 1, false)).toBe(0)
  const steer = detect(rest, [-1, 1, 0, 0])!
  expect(normalize(steer, 0.7, true)).toBe(-0.7)
  expect(normalize(steer, 0.01, true)).toBe(0)
})
afterEach(() => vi.unstubAllGlobals())
it('달리다 장치가 빠지면 밟고 있던 페달을 놓고, 장치가 없으면 키보드 값을 건드리지 않는다', () => {
  const pad = { id: 'wheel', bindings: [0, 1, 2].map((index) => ({ index, rest: 0, full: 1 })) }
  let plugged = false
  vi.stubGlobal('navigator', {
    getGamepads: () => [plugged ? { id: 'wheel', axes: [0.5, 0.8, 0], buttons: [] } : null],
  })
  const c = { ...controls(), throttle: 0.4 }
  readPad(pad, c, false)
  expect(c.throttle).toBe(0.4)
  plugged = true
  readPad(pad, c, false)
  expect([c.steer, c.throttle]).toEqual([0.5, 0.8])
  plugged = false
  readPad(pad, c, false)
  expect([c.steer, c.throttle]).toEqual([0, 0])
})
it('28fps 미만 두 초마다 한 단계씩 화질을 낮춘다', () => {
  const check = quality()
  check(1)
  const levels = []
  for (let i = 1; i <= 160; i++) {
    const result = check(1 + i * 50)
    if (result) levels.push(result.level)
  }
  expect(levels).toEqual([1, 2, 3, 3])
})

it('긴 초기 로딩과 일시정지 시간은 화질 판단에서 제외한다', () => {
  const check = quality()
  check(1)
  expect(check(4001)).toBeUndefined()
  for (let i = 1; i < 100; i++) check(4001 + i * 20)
  expect(check(6001)).toEqual({ fps: 50.5, level: 0 })
  expect(check(11001)).toBeUndefined()
  for (let i = 1; i < 40; i++) check(11001 + i * 50)
  expect(check(13001)?.level).toBe(1)
})
