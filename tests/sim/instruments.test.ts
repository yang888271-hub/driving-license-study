import { expect, it } from 'vitest'
import { instrumentPose } from '../../src/sim/render/instruments'

it('정면에서 계기판은 운전대 중앙에 맞고 시트를 높이면 아래로 이동한다', () => {
  const rest = instrumentPose(0, 0, 0, 0)!
  expect(rest.x).toBeCloseTo(0)
  expect(rest.y).toBeCloseTo(0)
  expect(rest.scale).toBe(1)
  expect(instrumentPose(0, 0, 0, .03)!.y).toBeGreaterThan(4)
  expect(instrumentPose(0, 0, 0, -.02)!.y).toBeLessThan(0)
})

it('좌우 시선 이동과 몸의 기울기에 대해 계기판이 대칭으로 움직인다', () => {
  const left = instrumentPose(-.52, .1, -.01, .01)!
  const right = instrumentPose(.52, .1, .01, .01)!
  expect(left.x).toBeGreaterThan(0)
  expect(right.x).toBeCloseTo(-left.x)
  expect(left.scale).toBeCloseTo(right.scale)
  expect(left.y).toBeCloseTo(right.y)
})

it('사각지대를 볼 때 시야 밖 계기판을 숨긴다', () => {
  expect(instrumentPose(Math.PI / 2, 0, 0, 0)).toBeNull()
  expect(instrumentPose(-Math.PI / 2, 0, 0, 0)).toBeNull()
})
