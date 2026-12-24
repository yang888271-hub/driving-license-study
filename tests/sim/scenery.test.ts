import { describe, expect, it } from 'vitest'
import { models } from '../../src/sim/render/models'
import { randomSource } from '../../src/sim/render/landscape'
import { skyline } from '../../src/sim/render/skyline'

describe('도로 풍경', () => {
  it('모든 차량의 회전축은 차체와 분리되고 바퀴 반지름만큼 지면에서 떨어져 있다', () => {
    const kit = models()
    try {
      for (const look of ['sedan', 'suv', 'truck', 'exam', 'bus', 'ambulance', 'bike'] as const) {
        const { geo } = kit.get(look)
        const { position, axle } = geo.attributes
        expect(axle.count).toBe(position.count)
        const wheelCenters = new Set<number>()
        let body = 0
        let deviation = 0
        for (let i = 0; i < position.count; i++) {
          const radius = axle.getX(i)
          if (radius === 0) {
            body++
            continue
          }
          const z = axle.getY(i)
          wheelCenters.add(z)
          const distance = Math.hypot(position.getY(i) - radius, position.getZ(i) - z)
          deviation = Math.max(deviation, distance - radius)
        }
        expect(body).toBeGreaterThan(0)
        expect(wheelCenters.size).toBe(2)
        expect(deviation).toBeLessThan(0.001)
      }
    } finally {
      kit.dispose()
    }
  })

  it('안개 속에서는 원거리 건물이나 전망탑을 합성하지 않는다', () => {
    const context = {} as CanvasRenderingContext2D
    expect(() => skyline(context, 1, 'fog', '#ffffff', randomSource(511))).not.toThrow()
  })
})
