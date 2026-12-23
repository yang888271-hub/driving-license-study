import { quality } from './quality'
import { course } from './course'
import type { Track } from '../core/track'
import * as T from 'three'
import { panorama, terrainMap, randomSource } from './landscape'
import { mirrors } from './mirrors'
import { hill, type Vehicle, type ControlState } from '../core/vehicle'

// 물리 좌표 +x는 전방(-Z), +y는 오른쪽(+X).
export function scene(canvas: HTMLCanvasElement, track?: Track) {
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) return null
  const renderer = new T.WebGLRenderer({ canvas, context })
  const mobile = matchMedia('(pointer: coarse)').matches
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2))
  renderer.info.autoReset = false
  const adapt = quality()
  let tier = 0,
    frame = 0
  const world = new T.Scene()
  world.background = new T.Color(0x89cef6)
  world.fog = new T.FogExp2(0xd9eff8, 0.009)
  const camera = new T.PerspectiveCamera(55, 1, 0.06, 650)
  const sun = new T.DirectionalLight(0xfff4dc, 2)
  sun.position.set(-50, 80, 30)
  world.add(sun, new T.HemisphereLight(0xf4faff, 0xc5c8a6, 1.7))
  const sky = panorama()
  world.add(sky)
  const random = randomSource(951)
  const asphalt = new T.MeshLambertMaterial({ map: terrainMap(true) })
  const grass = new T.MeshLambertMaterial({ map: terrainMap(false) })
  const cube = new T.BoxGeometry()
  const cone = new T.ConeGeometry(0.5, 1, 8)
  const ball = new T.DodecahedronGeometry(0.5)
  const material = new T.MeshLambertMaterial({ flatShading: true })
  const batches = new Map<T.BufferGeometry, Array<[T.Matrix4, T.Color]>>()
  function shape(
    x: number,
    y: number,
    h: number,
    w: number,
    t: number,
    l: number,
    color: number,
    geo: T.BufferGeometry = cube,
    pitch = 0,
  ) {
    const obj = new T.Object3D()
    obj.position.set(y, h, -x)
    obj.rotation.x = pitch
    obj.scale.set(w, t, l)
    obj.updateMatrix()
    if (!batches.has(geo)) batches.set(geo, [])
    batches.get(geo)!.push([obj.matrix, new T.Color(color)])
  }
  const ground = (x: number, y = 0) => (track ? track.height(x, y) : hill(x, y))
  const layout = track ? course(world, track) : null
  if (!track) {
    for (const [start, end] of [
      [-450, 30],
      [30, 54],
      [54, 450],
    ]) {
      const x = (start + end) / 2,
        pitch = Math.atan((ground(end) - ground(start)) / (end - start))
      const strip = (y: number, w: number, h: number, color: number, t = 0.02) =>
        shape(x, y, ground(x) + h, w, t, (end - start) / Math.cos(pitch), color, cube, pitch)
      for (const mat of [asphalt, grass]) {
        const road = mat === asphalt
        const w = road ? 7 : 920
        const length = (end - start) / Math.cos(pitch)
        const plane = new T.PlaneGeometry(w, length)
        const uv = plane.attributes.uv
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, (uv.getX(i) * w) / 7, (uv.getY(i) * (end - start) + start) / 7)
        }
        const mesh = new T.Mesh(plane, mat)
        mesh.position.set(road ? -1.5 : 0, ground(x) - (road ? 0 : 0.025), -x)
        mesh.rotation.x = pitch - Math.PI / 2
        world.add(mesh)
      }
      strip(-1.5, 0.13, 0.006, 0xffbf23)
      for (const side of [-1, 1]) {
        strip(-1.5 + side * 3, 0.13, 0.006, 0xffffff)
        strip(-1.5 + side * 3.45, 0.18, 0.06, 0xbfcad1, 0.14)
        strip(-1.5 + side * 4, 0.12, 0.6, 0xe3e7eb, 0.22)
      }
    }
    for (let x = -400; x < 420; x += 4) {
      const h = ground(x)
      for (const s of [-1, 1]) {
        const y = -1.5 + s * 4
        shape(x, y, h + 0.34, 0.11, 0.68, 0.11, 0x687884)
        shape(x, y, h + 0.72, 0.17, 0.13, 0.12, 0xff8d20)
        if (x % 8 === 0) {
          const offset = y + s * (2.6 + 7 * random())
          const scale = 0.65 + random() * 0.85
          shape(x, offset, h + 1.45 * scale, 0.32 * scale, 3 * scale, 0.32 * scale, 0x73513b)
          for (let i = 0; i < 9; i++) {
            const angle = i * 2.4
            const r = Math.sqrt(i) * 0.54 * scale
            const width = (2.1 + random()) * scale
            shape(
              x + r * Math.cos(angle),
              offset + r * Math.sin(angle),
              h + (5.5 - i * 0.32) * scale,
              width,
              width * 1.16,
              width,
              [0x89ad42, 0x72a041, 0x598738, 0x447b38, 0x316537][Math.floor(i / 2)],
              ball,
            )
          }
          shape(x, offset, h, 5 * scale, 0.08, 4 * scale, 0x63833b, ball)
        }
      }
      if (x >= 28 && x <= 56) {
        shape(x, 1.78, h + 0.22, 0.31, 0.46, 0.31, 0xf76120, cone)
        shape(x, 1.78, h + 0.23, 0.18, 0.085, 0.18, 0xffffff)
      }
    }
    for (const [geometry, items] of batches) {
      const mesh = new T.InstancedMesh(geometry, material, items.length)
      items.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      world.add(mesh)
    }
  }
  const sign = document.createElement('canvas')
  sign.width = 512
  sign.height = 256
  const pen = sign.getContext('2d')!
  pen.fillStyle = '#ffcc39'
  pen.fillRect(0, 0, 512, 256)
  pen.strokeStyle = pen.fillStyle = '#202736'
  pen.lineWidth = 10
  pen.strokeRect(12, 12, 488, 232)
  pen.textAlign = 'center'
  pen.font = 'bold 106px sans-serif'
  pen.fillText('↗ 12%', 256, 132)
  pen.font = 'bold 54px sans-serif'
  pen.fillText('오르막 시작', 256, 208)
  const map = new T.CanvasTexture(sign)
  map.colorSpace = T.SRGBColorSpace
  const board = new T.Mesh(new T.PlaneGeometry(2.4, 1.2), new T.MeshBasicMaterial({ map }))
  board.position.set(2.9, 1.85, -30)
  const pole = new T.Mesh(new T.BoxGeometry(0.1, 1.4, 0.1), material)
  pole.position.set(2.9, 0.7, -30)
  if (!track) world.add(board, pole)
  const shade = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: 0x07121d, opacity: 0.24, transparent: true, depthWrite: false }),
  )
  shade.scale.set(1.2, 2.6, 1)
  world.add(shade)
  const rear = mirrors(renderer, world, canvas, mobile)
  let previousV = 0
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return {
    draw(
      a: Vehicle,
      c: ControlState,
      options: { left: number; right: number; fov: number; reduce: boolean },
      run?: {
        t: number
        phase: number
        help: boolean
        top: boolean
        actors?: import('../traffic/city').Actor[]
      },
    ) {
      renderer.info.reset()
      const perf = adapt(performance.now())
      if (perf) {
        canvas.dataset.fps = perf.fps.toFixed(1)
        if (tier !== perf.level) {
          tier = perf.level
          shade.visible = tier < 1
          if (tier === 2) {
            renderer.setPixelRatio(Math.max(0.75, renderer.getPixelRatio() * 0.7))
            resize()
          }
        }
      }
      const cos = Math.cos(a.yaw),
        sin = Math.sin(a.yaw)
      camera.position.set(
        a.y + a.base * sin - 0.42 * cos,
        ground(a.x + a.base * cos) + 1.75,
        -a.x - a.base * cos - 0.42 * sin,
      )
      const fov = options.reduce ? Math.max(45, options.fov - 6) : options.fov
      if (camera.fov !== fov) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
      const shake = options.reduce
        ? 0
        : Math.min(0.012, Math.max(0, previousV - a.v) * 0.035) + Math.sin(a.x * 2) * a.pitch * 0.02
      previousV = a.v
      camera.rotation.set(
        a.pitch - 0.075 + (c.gaze.pitch * Math.PI) / 180 - shake,
        -a.yaw - (c.gaze.yaw * Math.PI) / 180,
        0,
        'YXZ',
      )
      if (run) {
        layout?.update(a, c, run.t, run.phase, run.help, run.actors)
        if (run.top) {
          camera.position.set(a.y, 19 + ground(a.x), -a.x)
          camera.rotation.set(-Math.PI / 2, -a.yaw, 0, 'YXZ')
        }
      }
      sky.position.copy(camera.position)
      shade.position.set(
        a.y + a.base * sin * 0.5,
        ground(a.x) + 0.044 + a.base * Math.sin(a.pitch) * 0.5,
        -a.x - a.base * cos * 0.5,
      )
      shade.rotation.set(a.pitch - Math.PI / 2, -a.yaw, 0, 'YXZ')
      if (tier < 3 || frame++ % 2 === 0) rear.draw(a, ground(a.x), options.left, options.right)
      renderer.render(world, camera)
      rear.composite()
      canvas.dataset.drawCalls = String(renderer.info.render.calls)
    },
    dispose() {
      layout?.dispose()
      shade.material.dispose()
      rear.dispose()
      observer.disconnect()
      world.children.forEach((child) => {
        if (child instanceof T.InstancedMesh) child.dispose()
        if (child instanceof T.Mesh) child.geometry.dispose()
      })
      for (const mat of [sky.material, asphalt, grass]) {
        mat.map?.dispose()
        mat.dispose()
      }
      map.dispose()
      material.dispose()
      board.material.dispose()
      renderer.dispose()
    },
  }
}
