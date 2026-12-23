import * as T from 'three'
import type { Vehicle } from '../core/vehicle'

const radians = Math.PI / 180
export function mirrors(
  renderer: T.WebGLRenderer,
  world: T.Scene,
  canvas: HTMLCanvasElement,
  mobile: boolean,
) {
  const host = canvas.parentElement!
  const overlay = new T.Scene()
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  ortho.position.z = 1
  const plane = new T.PlaneGeometry(1, 1)
  const rig = new T.Group()
  world.add(rig)
  const parts: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[] = []
  function part(geometry: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ color }))
    mesh.position.set(x, y, z)
    parts.push(mesh)
    rig.add(mesh)
    return mesh
  }
  part(new T.BoxGeometry(1.72, 0.53, 3.15), 0xdee8f2, 0, 1, 0.66)
  part(new T.BoxGeometry(1.74, 0.09, 3.15), 0x345065, 0, 0.74, 0.66)
  for (const side of [-1, 1]) {
    part(new T.CylinderGeometry(0.32, 0.32, 0.22, 24), 0x191d22, side * 0.73, 0.32, 0).rotation.z =
      Math.PI / 2
    part(new T.CylinderGeometry(0.18, 0.18, 0.23, 16), 0x9aa7b5, side * 0.73, 0.32, 0).rotation.z =
      Math.PI / 2
  }
  const views = ([-1, 0, 1] as const).map((side) => {
    const name = side === 0 ? 'room' : side === 1 ? 'right' : 'left'
    const el = host.querySelector<HTMLElement>('[data-input="' + name + '"]')!
    const camera = new T.PerspectiveCamera(side ? 48 : 34, 2, 0.05, 650)
    const size = mobile ? 256 : 512
    const target = new T.WebGLRenderTarget(size, size / 2)
    // 후방 카메라의 수평축을 한 번만 반전한다.
    target.texture.repeat.x = -1
    target.texture.offset.x = 1
    const mesh = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map: target.texture, depthTest: false, depthWrite: false }),
    )
    overlay.add(mesh)
    return { el, side, target, camera, mesh }
  })
  let index = 0
  function layout() {
    for (const { el, mesh } of views) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      mesh.scale.set((2 * el.offsetWidth) / w, (2 * el.offsetHeight) / h, 1)
      mesh.position.set(
        (2 * el.offsetLeft + el.offsetWidth) / w - 1,
        1 - (2 * el.offsetTop + el.offsetHeight) / h,
        0,
      )
      mesh.renderOrder = el.classList.contains('zoomed') ? 2 : 1
    }
  }
  const observer = new ResizeObserver(layout)
  views.forEach(({ el }) => observer.observe(el))
  observer.observe(canvas)
  layout()
  return {
    draw(a: Vehicle, height: number, left: number, right: number) {
      const { camera, side, target } = views[index++ % 3]
      rig.position.set(a.y, height, -a.x)
      rig.rotation.set(a.pitch, -a.yaw, 0, 'YXZ')
      rig.visible = !!side
      camera.position
        .set(side * 1.14, side ? 1.64 : 1.85, -a.base)
        .applyQuaternion(rig.quaternion)
        .add(rig.position)
      camera.rotation.set(
        -a.pitch - (side ? (side < 0 ? left : right) : 7) * radians,
        Math.PI - a.yaw + side * 20 * radians,
        0,
        'YXZ',
      )
      renderer.setRenderTarget(target)
      renderer.render(world, camera)
      rig.visible = false
      renderer.setRenderTarget(null)
    },
    composite() {
      renderer.autoClear = false
      renderer.render(overlay, ortho)
      renderer.autoClear = true
    },
    dispose() {
      observer.disconnect()
      world.remove(rig)
      for (const p of parts) {
        p.geometry.dispose()
        p.material.dispose()
      }
      plane.dispose()
      for (const v of views) {
        v.target.dispose()
        v.mesh.material.dispose()
      }
    },
  }
}
