import { expect, it } from 'vitest'
import { detect, normalize } from '../../src/sim/input/gamepad'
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
