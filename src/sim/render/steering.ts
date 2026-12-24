import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { interiorFov } from './instruments'
import { painted } from './materials'
import { randomSource } from './landscape'
import type { Weather } from '../core/track'

// 운전자의 눈에서 약 48cm 떨어진 운전대. 근거리만 별도의 깊이 버퍼로 그린다.
export function steering(weather: Weather, environment: T.Texture) {
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(interiorFov, 1, 0.04, 3)
  const wheel = new T.Group(),
    hands = new T.Group(),
    column = new T.Group()
  scene.add(column)
  column.add(wheel, hands)
  scene.environment = environment
  const night = weather === 'night',
    dusk = weather === 'sunset'
  const key = new T.DirectionalLight(dusk ? 0xffaa61 : 0xfff4e0)
  const fill = new T.HemisphereLight(0xcfe1ff, 0x70685e, 1.1)
  scene.add(key, fill)
  const leather = painted(1024, 128, (ctx) => {
    const rng = randomSource(813)
    ctx.fillStyle = '#484c53'
    ctx.fillRect(0, 0, 1024, 128)
    for (let i = 0; i < 36000; i++) {
      ctx.fillStyle = rng() < 0.5 ? '#e8edff19' : '#05050939'
      ctx.fillRect(rng() * 1024, rng() * 128, 1.6, 1)
    }
    for (let x = 0; x < 1024; x += 4)
      for (let y = 0; y < 128; y += 4) {
        ctx.fillStyle = '#10131799'
        ctx.fillRect(x + (y % 8 ? 2 : 0), y, 1.5, 1.5)
      }
    for (let x = 0; x < 1024; x += 8) {
      ctx.fillStyle = '#14171f'
      ctx.fillRect(x, 46, 8, 5)
      ctx.fillStyle = '#afa9a0'
      ctx.fillRect(x, 47, 5, 1.8)
      ctx.fillRect(x + 1, 49, 5, 1)
    }
    for (const x of [0, 1020]) {
      ctx.fillStyle = '#d59342'
      ctx.fillRect(x, 0, 4, 128)
    }
  })
  const rimMat = new T.MeshStandardMaterial({ map: leather, bumpMap: leather, bumpScale: 0.00024, roughness: 0.57 })
  const rim = new T.Mesh(new T.TorusGeometry(0.188, 0.0185, 20, 144), rimMat)
  rim.rotation.z = Math.PI / 2
  wheel.add(rim)
  // 교차하는 손가락, 손등, 소매를 하나의 정점 색상 메시로 합친다.
  const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.69 })
  function batch(
    group: T.Object3D,
    build: (
      part: (g: T.BufferGeometry, col: number, x: number, y: number, z: number, rz?: number, ry?: number) => void,
    ) => void,
  ) {
    const parts: T.BufferGeometry[] = []
    build((g, col, x, y, z, rz = 0, ry = 0) => {
      const shape = g.index ? g.toNonIndexed() : g
      shape.rotateY(ry).rotateZ(rz).translate(x, y, z)
      const c = new T.Color(col),
        count = shape.attributes.position.count
      const rgb = new Float32Array(3 * count)
      for (let i = 0; i < count; i++) c.toArray(rgb, i * 3)
      shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
      parts.push(shape)
    })
    group.add(new T.Mesh(mergeGeometries(parts), solid))
    for (const g of parts) g.dispose()
  }
  const pad = (x: number, y: number, z: number, r: number) => new RoundedBoxGeometry(x, y, z, 2, r)
  const oval = (x: number, y: number, z: number) => new T.SphereGeometry(1, 14, 10).scale(x, y, z)
  batch(wheel, (part) => {
    part(pad(0.145, 0.108, 0.054, 0.025), 0x292d35, 0, -0.012, 0.003)
    for (const side of [-1, 1]) {
      part(pad(0.135, 0.04, 0.021, 0.009), 0x1b1e23, side * 0.12, -0.01, -0.004, side * 0.08)
      part(pad(0.126, 0.005, 0.023, 0.002), 0x858e96, side * 0.116, -0.027, -0.002, side * 0.08)
      part(pad(0.04, 0.018, 0.006, 0.003), 0x10151c, side * 0.098, -0.007, 0.007)
      for (let j = -1; j <= 1; j++)
        part(pad(0.007, 0.001, 0.001, 0.0003), 0xb9c5cc, side * 0.098 + j * 0.011, -0.006, 0.011)
    }
    part(pad(0.04, 0.145, 0.017, 0.007), 0x454b52, 0, -0.115, -0.005)
    part(new T.TorusGeometry(0.018, 0.0016, 6, 32), 0xaab1bc, 0, -0.008, 0.031)
  })
  batch(hands, (part) => {
    for (const side of [-1, 1]) {
      const x = side * 0.184
      part(pad(0.079, 0.19, 0.074, 0.03), 0x202c3b, x + side * 0.042, -0.103, 0.054, side * 0.32)
      part(pad(0.069, 0.047, 0.058, 0.018), 0x16191f, x + side * 0.017, -0.032, 0.04, side * 0.32)
      part(pad(0.07, 0.005, 0.059, 0.002), 0x897762, x + side * 0.016, -0.028, 0.039, side * 0.32)
      part(oval(0.034, 0.053, 0.026), 0x393c43, x, 0.018, 0.025, side * 0.17)
      for (let i = 0; i < 4; i++) {
        const px = x + side * (0.004 + i * 0.0025),
          py = 0.057 - i * 0.016
        part(oval(0.025 - i * 0.001, 0.011, 0.022), 0x333841, px, py, 0.007, side * 0.18)
        part(oval(0.01, 0.009, 0.015), 0x282b32, px - side * 0.017, py, -0.008)
        part(oval(0.013, 0.007, 0.005), 0x4b5058, px + side * 0.004, py, 0.029, side * 0.12)
      }
      part(oval(0.016, 0.038, 0.015), 0x41454c, x - side * 0.02, 0.028, 0.032, -side * 0.58)
      part(oval(0.012, 0.021, 0.014), 0x343942, x - side * 0.034, 0.05, 0.023, side * 0.12)
      for (let j = -1; j <= 1; j++)
        part(oval(0.001, 0.015, 0.001), 0x777a7b, x + j * 0.008, 0.009, 0.051, side * 0.18)
    }
  })
  // 계기판 차광 후드와 깊게 들어간 검은 계기판
  batch(scene, (part) => {
    part(pad(0.52, 0.28, 0.145, 0.067), 0x262b33, 0, -0.265, -0.708)
    part(pad(0.502, 0.259, 0.055, 0.026), 0x0c0e12, 0, -0.27, -0.62)
    for (const side of [-1, 1]) {
      const x = side * 0.339
      part(pad(0.15, 0.074, 0.038, 0.015), 0x191e23, x, -0.234, -0.649, 0, -side * 0.14)
      for (let i = 0; i < 6; i++)
        part(
          pad(0.128, 0.005, 0.015, 0.002),
          i === 2 ? 0x929ca3 : 0x383d45,
          x,
          -0.21 - i * 0.009,
          -0.626,
          0,
          -side * 0.14,
        )
      part(pad(0.24, 0.004, 0.01, 0.002), 0x8a97a1, side * 0.385, -0.278, -0.636)
    }
  })
  let lastAspect = 0
  return {
    draw(
      renderer: T.WebGLRenderer,
      aspect: number,
      yaw: number,
      pitch: number,
      angle: number,
      heading: number,
      shade: number,
      seat: number,
      sway: number,
      heave: number,
    ) {
      if (Math.abs(yaw) > 1.45 || pitch > 0.62) return
      if (aspect !== lastAspect) {
        eye.aspect = lastAspect = aspect
        eye.updateProjectionMatrix()
      }
      eye.position.set(sway, seat + heave, 0)
      eye.rotation.set(pitch, -yaw, 0, 'YXZ')
      column.position.set(0, -0.257, -0.484)
      column.rotation.x = -0.08
      wheel.rotation.z = -angle
      hands.rotation.z = -0.36 * Math.tanh(angle / 0.75)
      const direction = heading - (dusk ? 0.106 : 1.015)
      key.position.set(Math.sin(direction), dusk ? 0.38 : 1, -Math.cos(direction))
      key.intensity = (night ? 0.25 : dusk ? 3.4 : 2.1) * (1 - shade * 0.92)
      fill.intensity = (night ? 0.68 : 1.5) - shade * 0.43
      scene.environmentIntensity = (night ? 0.13 : 0.32) * (1 - shade * 0.8)
      renderer.autoClear = false
      renderer.clearDepth()
      renderer.render(scene, eye)
      renderer.autoClear = true
    },
    dispose() {
      scene.traverse((m) => {
        if (m instanceof T.Mesh) m.geometry.dispose()
      })
      solid.dispose()
      rimMat.dispose()
      leather.dispose()
    },
  }
}
