import * as T from 'three'
import { painted } from './materials'
import type { Point } from '../core/track'

// 바닥에 가까운 곳의 가려진 빛. 차량과 가로수, 기둥까지 한 번에 그린다.
export function contactShadows(world: T.Scene) {
  const texture = painted(96, 96, (ctx) => {
    const image = ctx.createImageData(96, 96)
    for (let i = 0; i < 96 * 96; i++) {
      const u = ((i % 96) - 47.5) / 48,
        v = (Math.floor(i / 96) - 47.5) / 48
      const dist = Math.pow(u ** 4 + v ** 4, 0.25)
      const alpha = 1 - T.MathUtils.smoothstep(dist, 0.23, 1)
      image.data.set([255, 255, 255, alpha * 238], i * 4)
    }
    ctx.putImageData(image, 0, 0)
  })
  const mat = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.93,
    toneMapped: false,
    blending: T.CustomBlending,
    blendSrc: T.ZeroFactor,
    blendDst: T.OneMinusSrcColorFactor,
    premultipliedAlpha: true,
    fog: false,
  })
  const quad = new T.PlaneGeometry().rotateX(-Math.PI / 2)
  const mesh = new T.InstancedMesh(quad, mat, 480)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  world.add(mesh)
  const obj = new T.Object3D(),
    color = new T.Color()
  let count = 0
  type Patch = [Point, number, number, number, number]
  const patches: Patch[] = []
  function add(p: Point, h: number, w: number, l: number, opacity: number) {
    if (count >= 480) return
    obj.position.set(p.y, h, -p.x)
    obj.rotation.y = -p.yaw
    obj.scale.set(w, 1, l)
    obj.updateMatrix()
    mesh.setMatrixAt(count, obj.matrix)
    mesh.setColorAt(count++, color.setRGB(opacity, opacity * 0.94, opacity * 0.83))
  }
  return {
    fixed(...args: Patch) {
      patches.push(args)
    },
    reset() {
      count = 0
    },
    add,
    finish(eye: { x: number; y: number }) {
      for (const patch of patches) {
        const d = (patch[0].x - eye.x) ** 2 + (patch[0].y - eye.y) ** 2
        if (d < 115 ** 2)
          add(patch[0], patch[1], patch[2], patch[3], patch[4] * (1 - T.MathUtils.smoothstep(d, 75 ** 2, 115 ** 2)))
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    dispose() {
      mesh.dispose()
      quad.dispose()
      mat.dispose()
      texture.dispose()
    },
  }
}
