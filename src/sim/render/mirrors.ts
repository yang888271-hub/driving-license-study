import * as T from 'three'
import type { Vehicle } from '../core/vehicle'
import type { Models } from './models'

const radians = Math.PI / 180
export function mirrors(
  renderer: T.WebGLRenderer,
  world: T.Scene,
  canvas: HTMLCanvasElement,
  mobile: boolean,
  kit: Models,
  sedan: boolean,
) {
  const host = canvas.parentElement!
  const overlay = new T.Scene()
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  ortho.position.z = 1
  const plane = new T.PlaneGeometry(1, 1)
  const rig = new T.Group()
  world.add(rig)
  // 거울에 비치는 내 차. 모형의 중심은 뒤차축보다 앞에 있다.
  const own = new T.Mesh(kit.get(sedan ? 'sedan' : 'exam').geo, kit.skin)
  own.position.z = sedan ? -1.38 : -1.3
  rig.add(own)
  const views = ([-1, 0, 1] as const).map((side) => {
    const name = side === 0 ? 'room' : side === 1 ? 'right' : 'left'
    const el = host.querySelector<HTMLElement>('[data-input="' + name + '"]')!
    const camera = new T.PerspectiveCamera(side ? 48 : 34, 2, 0.05, mobile ? 290 : 600)
    const size = mobile ? 256 : 512
    const target = new T.WebGLRenderTarget(size, size / 2, { type: T.HalfFloatType })
    // 후방 카메라의 수평축을 한 번만 반전한다.
    target.texture.repeat.x = -1
    target.texture.offset.x = 1
    const mesh = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map: target.texture, depthTest: false, depthWrite: false }),
    )
    overlay.add(mesh)
    return { el, side, target, camera, mesh, home: new T.Vector2(), offset: new T.Vector2() }
  })
  let index = 0
  let yaw = 0, pitch = 0, focal = 1, aspect = 1
  // 거울 테두리의 터치 영역과 후방 영상을 같은 위치로 옮긴다.
  function project() {
    for (const { el, mesh, home, offset } of views) {
      const fixed = el.matches('.held,.zoomed')
      const direction = Math.atan(home.x * aspect / focal) - yaw
      const x = fixed || !yaw ? home.x : Math.abs(direction) > 1.52
        ? Math.sign(direction) * 4 : Math.tan(direction) * focal / aspect
      const y = fixed ? home.y : home.y - focal * Math.tan(pitch)
      mesh.position.set(x, y, 0)
      const dx = (x - home.x) * aspect * 50, dy = (home.y - y) * 50
      if (offset.x !== dx || offset.y !== dy) {
        offset.set(dx, dy)
        el.style.translate = dx || dy ? `${dx}cqh ${dy}cqh` : ''
      }
    }
  }
  function layout() {
    for (const { el, mesh, home, camera, side } of views) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (el.offsetHeight <= 8 || !w || !h) continue
      camera.aspect = (el.offsetWidth - 8) / (el.offsetHeight - 8)
      camera.fov = side ? (camera.aspect < 1.25 ? 69 : 48) : 34
      camera.updateProjectionMatrix()
      // 둥근 테두리 밖으로 모서리가 나오지 않게 조금 작게 그린다.
      mesh.scale.set((2 * (el.offsetWidth - 8)) / w, (2 * (el.offsetHeight - 8)) / h, 1)
      aspect = w / Math.max(h, 1)
      home.set(
        (2 * el.offsetLeft + el.offsetWidth) / w - 1,
        1 - (2 * el.offsetTop + el.offsetHeight) / h,
      )
      mesh.renderOrder = el.classList.contains('zoomed') ? 2 : 1
    }
    project()
  }
  const observer = new ResizeObserver(layout)
  views.forEach(({ el }) => observer.observe(el))
  observer.observe(canvas)
  layout()
  return {
    look(horizontal: number, vertical: number, scale: number) {
      if (yaw === horizontal && pitch === vertical && focal === scale) return
      yaw = horizontal
      pitch = vertical
      focal = scale
      project()
    },
    draw(a: Vehicle, height: number, left: number, right: number) {
      const { camera, side, target } = views[index++ % 3]
      rig.position.set(a.y, height, -a.x)
      rig.rotation.set(a.pitch, -a.yaw, 0, 'YXZ')
      rig.visible = !!side
      camera.position
        .set(side * 1.12, side ? (sedan ? 1.12 : 1.6) : sedan ? 1.35 : 1.95, side ? -a.base - 0.35 : 1.2)
        .applyQuaternion(rig.quaternion)
        .add(rig.position)
      camera.rotation.set(
        -a.pitch - (side ? (side < 0 ? left : right) : 7) * radians,
        Math.PI - a.yaw + side * (camera.aspect < 1.25 ? 14 : 20) * radians,
        0,
        'YXZ',
      )
      renderer.setRenderTarget(target)
      renderer.render(world, camera)
      rig.visible = false
      renderer.setRenderTarget(null)
    },
    /** 위에서 내려다볼 때만 내 차를 보여 준다. */
    body(a: Vehicle, height: number, on: boolean) {
      rig.position.set(a.y, height, -a.x)
      rig.rotation.set(a.pitch, -a.yaw, 0, 'YXZ')
      rig.visible = on
    },
    composite() {
      renderer.autoClear = false
      renderer.render(overlay, ortho)
      renderer.autoClear = true
    },
    dispose() {
      observer.disconnect()
      world.remove(rig)
      plane.dispose()
      for (const v of views) {
        v.target.dispose()
        v.mesh.material.dispose()
      }
    },
  }
}
