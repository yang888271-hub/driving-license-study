import * as T from 'three'
import type { Track } from '../core/track'
import type { Actor } from '../traffic/city'
export function trafficView(world: T.Scene, track: Track) {
  const material = new T.MeshLambertMaterial()
  const fleet = new T.InstancedMesh(new T.BoxGeometry(), material, 180)
  fleet.frustumCulled = false
  world.add(fleet)
  const obj = new T.Object3D(),
    color = new T.Color()
  return {
    draw(actors: Actor[], t: number) {
      let count = 0
      for (const [i, a] of actors.entries()) {
        const p = track.at(a.s, a.d)
        const yaw = p.yaw + (a.v < 0 ? Math.PI : 0)
        function block(x: number, y: number, h: number, w: number, l: number, z: number, tint: number) {
          obj.position.set(
            p.y + x * Math.sin(yaw) + y * Math.cos(yaw),
            h,
            -p.x - x * Math.cos(yaw) + y * Math.sin(yaw),
          )
          obj.rotation.y = -yaw
          obj.scale.set(w, z, l)
          obj.updateMatrix()
          fleet.setMatrixAt(count, obj.matrix)
          fleet.setColorAt(count++, color.set(tint))
        }
        if (a.kind === 'person') {
          block(0, 0, 1.46, 0.3, 0.31, 0.34, 0xdfaa82)
          block(0, 0, 1, 0.36, 0.42, 0.61, i % 2 ? 0xff6e52 : 0x55a9eb)
          for (const side of [-1, 1])
            block(0.11 * side, Math.sin(t * 7) * 0.14 * side, 0.38, 0.16, 0.17, 0.73, 0x223345)
        } else {
          const bus = a.kind === 'bus',
            emergency = a.kind === 'ambulance',
            len = bus ? 7.6 : 4.4
          const paint = bus
            ? 0xffbd12
            : emergency
              ? 0xffffff
              : [0x637d9d, 0xe7edee, 0x903831, 0x444749][i % 4]
          block(0, 0, 0.65, 1.78, len, 0.88, paint)
          block(-0.1, 0, 1.27, 1.59, bus ? 7 : emergency ? 3.9 : 2.65, bus ? 1.3 : 0.67, 0x284358)
          block(-0.1, 0, bus ? 2 : 1.64, 1.62, bus ? 7 : 2.8, 0.1, paint)
          for (const side of [-1, 1]) {
            block(-len / 2, side * 0.61, 0.73, 0.38, 0.1, 0.23, 0xff2420)
            block(len / 2, side * 0.61, 0.74, 0.4, 0.1, 0.23, 0xfff8c8)
            for (const sign of [-1, 1]) block(sign * len * 0.3, side * 0.82, 0.28, 0.18, 0.64, 0.55, 0x171e2a)
          }
          if (bus || emergency)
            block(0, 0, bus ? 2.2 : 1.84, 1.3, 0.4, 0.28, Math.floor(t * 4) % 2 ? 0xff2222 : 0x188cff)
        }
      }
      fleet.count = count
      fleet.instanceMatrix.needsUpdate = true
      if (fleet.instanceColor) fleet.instanceColor.needsUpdate = true
    },
    dispose() {
      material.dispose()
    },
  }
}
