import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { cockpitLayout, shiftSlot } from './cockpitLayout'
import type { ControlState } from '../core/vehicle'
import { interiorFov } from './instruments'
import { painted } from './materials'
import { randomSource } from './landscape'
import type { Weather } from '../core/track'

// 운전자의 눈에서 약 48cm 떨어진 운전대. 근거리만 별도의 깊이 버퍼로 그린다.
export function steering(weather: Weather, environment: T.Texture, sedan: boolean, manual: boolean) {
  const layout = cockpitLayout(sedan)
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
    ctx.fillStyle = sedan ? '#323c49' : '#514e48'
    ctx.fillRect(0, 0, 1024, 128)
    for (let i = 0; i < 36000; i++) {
      ctx.fillStyle = rng() < 0.5 ? '#e8edff19' : '#05050939'
      ctx.fillRect(rng() * 1024, rng() * 128, 1.6, 1)
    }
    if (sedan)
      for (let x = 0; x < 1024; x += 4)
        for (let y = 0; y < 128; y += 4) {
          ctx.fillStyle = '#10131799'
          ctx.fillRect(x + (y % 8 ? 2 : 0), y, 1.5, 1.5)
        }
    for (let x = 0; x < 1024; x += 8) {
      ctx.fillStyle = '#14171f'
      ctx.fillRect(x, 46, 8, 5)
      ctx.fillStyle = sedan ? '#79c8f4' : '#b0a68f'
      ctx.fillRect(x, 47, 5, 1.8)
      ctx.fillRect(x + 1, 49, 5, 1)
    }
    if (!sedan)
      for (const x of [0, 1020]) {
        ctx.fillStyle = '#d59342'
        ctx.fillRect(x, 0, 4, 128)
      }
  })
  const rimMat = new T.MeshStandardMaterial({ map: leather, bumpMap: leather, bumpScale: 0.00024, roughness: 0.57 })
  const ring = new T.TorusGeometry(layout.wheelRadius, sedan ? 0.019 : 0.016, 20, 144)
  if (sedan) {
    // 회전 전 -X 쪽이 핸들 하단이다. 림 단면은 유지하고 중심선만 평평하게 한다.
    const pos = ring.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const center = Math.cos(ring.attributes.uv.getX(i) * Math.PI * 2) * layout.wheelRadius
      pos.setX(i, pos.getX(i) + Math.max(0, -0.149 - center))
    }
    ring.computeVertexNormals()
  }
  const rim = new T.Mesh(ring, rimMat)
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
    if (!sedan) {
      part(pad(0.185, 0.125, 0.054, 0.022), 0x3c3a37, 0, -0.009, 0.004)
      part(pad(0.156, 0.102, 0.012, 0.015), 0x262624, 0, -0.009, 0.032)
      part(pad(0.045, 0.006, 0.004, 0.002), 0xc5c2b5, 0, 0.015, 0.04)
      for (const side of [-1, 1]) {
        part(pad(0.142, 0.051, 0.031, 0.014), 0x373532, side * 0.139, 0.012, 0, side * 0.17)
        part(pad(0.14, 0.036, 0.027, 0.012), 0x2c2a29, side * 0.112, -0.089, 0, -side * 0.84)
      }
      return
    }
    part(pad(0.145, 0.108, 0.054, 0.025), 0x292d35, 0, -0.012, 0.003)
    for (const side of [-1, 1]) {
      part(pad(0.135, 0.04, 0.021, 0.009), 0x1b1e23, side * 0.12, -0.01, -0.004, side * 0.08)
      part(pad(0.126, 0.005, 0.023, 0.002), 0x858e96, side * 0.116, -0.027, -0.002, side * 0.08)
      part(pad(0.04, 0.018, 0.006, 0.003), 0x10151c, side * 0.098, -0.007, 0.007)
      for (let j = -1; j <= 1; j++)
        part(pad(0.007, 0.001, 0.001, 0.0003), 0xb9c5cc, side * 0.098 + j * 0.011, -0.006, 0.011)
    }
    for (const side of [-1, 1])
      part(pad(0.015, 0.115, 0.018, 0.006), 0xa9bbcf, side * 0.026, -0.098, -0.005, -side * 0.25)
    for (const side of [-1, 1]) {
      part(oval(0.015, 0.043, 0.014), 0x222b36, side * 0.145, 0.065, 0.001, -side * 0.41)
      part(pad(0.09, 0.004, 0.011, 0.002), 0xb4c4cd, side * 0.115, 0.013, 0.009, side * 0.1)
    }
    part(new T.TorusGeometry(0.018, 0.0016, 6, 32), 0xaab1bc, 0, -0.008, 0.031)
  })
  batch(hands, (part) => {
    for (const side of [-1, 1]) {
      const x = side * (layout.wheelRadius - 0.005)
      part(pad(0.079, 0.54, 0.074, 0.03).rotateX(-0.45), 0x202c3b, x + side * 0.087, -0.236, 0.172, side * 0.32)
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
    if (sedan) {
      // 매립형 와이드 디스플레이와 수평 송풍구
      part(pad(1.7, 0.19, 0.12, 0.044), 0x202931, 0.32, -0.302, -0.71)
      part(pad(1.68, 0.051, 0.054, 0.014), 0x10161c, 0.32, -0.242, -0.652)
      for (let i = 0; i < 3; i++)
        part(pad(1.66, 0.003, 0.018, 0.001), i === 1 ? 0x8e9ba7 : 0x333d4a, 0.32, -0.23 - i * 0.012, -0.62)
      part(pad(1.63, 0.004, 0.019, 0.002), 0x479abc, 0.32, -0.276, -0.619)
      part(pad(0.529, 0.148, 0.054, 0.022), 0x6a7480, 0, -0.207, -0.65)
      part(pad(0.522, 0.141, 0.053, 0.019), 0x070f17, 0, -0.207, -0.642)
      part(pad(0.212, 0.111, 0.038, 0.014), 0x0b1018, 0.359, -0.162, -0.592, 0, -0.22)
      return
    }
    part(pad(0.52, 0.28, 0.145, 0.067), 0x47433e, 0, -0.265, -0.708)
    part(pad(0.502, 0.259, 0.055, 0.026), 0x0c0e12, 0, -0.27, -0.62)
    for (const side of [-1, 1]) {
      const x = side < 0 ? -0.333 : 0.46
      part(pad(0.132, 0.15, 0.072, 0.02), 0x47443f, x, -0.242, -0.676)
      part(pad(0.108, 0.125, 0.052, 0.014), 0x121619, x, -0.244, -0.642)
      for (let i = 0; i < 8; i++)
        part(pad(0.094, 0.005, 0.012, 0.002), i === 3 ? 0x99988e : 0x414342, x, -0.2 - i * 0.013, -0.614)
      part(pad(0.038, 0.012, 0.017, 0.004), 0x828685, x, -0.243, -0.604)
    }
  })
  const display = sedan
    ? new T.Mesh(
        new T.PlaneGeometry(0.194, 0.094),
        new T.MeshBasicMaterial({
          map: painted(512, 256, () => {}),
          toneMapped: false,
        }),
      )
    : null
  if (display) {
    display.rotation.y = -0.22
    display.position.set(0.354, -0.162, -0.568)
    scene.add(display)
  }
  let previous = ''
  function updateDisplay(c: ControlState, speed: number) {
    const map = display?.material.map
    if (!map) return
    const gear = manual ? c.gear : c.selector
    const status = c.parkingBrake
      ? '주차 브레이크'
      : !c.seatbelt
        ? '안전벨트 확인'
        : manual
          ? '수동 변속'
          : '자동 변속'
    const id = gear + '/' + speed + status + c.ignition
    if (id === previous) return
    previous = id
    const ctx = (map.image as HTMLCanvasElement).getContext('2d')!
    const bg = ctx.createLinearGradient(0, 0, 512, 256)
    bg.addColorStop(0, '#18334a')
    bg.addColorStop(1, '#061223')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = '#7bdaf9'
    ctx.font = 'bold 25px sans-serif'
    ctx.fillText('주행 정보', 30, 43)
    ctx.fillText(c.ignition === 'off' ? 'OFF' : 'ON', 420, 43)
    ctx.fillRect(30, 61, 450, 2)
    ctx.fillRect(161, 92, 2, 78)
    ctx.font = 'bold 88px sans-serif'
    ctx.fillText(String(gear), 63, 162)
    ctx.fillStyle = '#eefaff'
    ctx.fillText(String(speed), 200, 162)
    ctx.font = '26px sans-serif'
    ctx.fillText('km/h', 210, 43)
    ctx.fillStyle = c.parkingBrake || !c.seatbelt ? '#ffc081' : '#9fbed7'
    ctx.fillText(status, 32, 228)
    map.needsUpdate = true
  }
  const mount = new T.Group(),
    stick = new T.Group()
  scene.add(mount)
  mount.position.fromArray(layout.lever)
  mount.add(stick)
  const length = layout.leverLength
  batch(mount, (part) => {
    if (sedan) {
      part(pad(0.212, 0.18, 0.6, 0.035), 0x222836, 0, -0.091, 0.068)
      for (const side of [-1, 1]) part(pad(0.008, 0.014, 0.45, 0.004), 0x89939e, side * 0.09, 0.003, 0.035)
    } else {
      part(pad(0.193, 0.244, 0.106, 0.022), 0x33322f, 0.01, 0.012, -0.118)
      part(pad(0.17, 0.043, 0.023, 0.006), 0x161816, 0.016, 0.105, -0.058)
      for (let i = 0; i < 3; i++)
        part(
          new T.CylinderGeometry(0.015, 0.016, 0.016, 18).rotateX(Math.PI / 2),
          0x858380,
          -0.04 + i * 0.056,
          0.106,
          -0.042,
        )
      part(pad(0.188, 0.16, 0.213, 0.032), 0x3c3c38, 0.008, -0.072, -0.016)
    }
    part(pad(0.158, 0.017, 0.185, 0.008), 0x939da3, 0, 0.008, 0)
    part(pad(0.143, 0.018, 0.176, 0.008), 0x101316, 0, 0.011, 0)
    if (manual)
      for (let i = 0; i < 5; i++)
        part(
          pad(0.117 - i * 0.019, 0.012, 0.134 - i * 0.019, 0.006),
          i % 2 ? 0x24272b : 0x34373b,
          0,
          0.021 + i * 0.008,
          0,
        )
    else part(pad(0.02, 0.005, 0.145, 0.002), 0x535b62, 0, 0.021, 0)
  })
  batch(stick, (part) => {
    part(new T.CylinderGeometry(0.009, 0.012, length, 14), 0xa2abb1, 0, length / 2, 0)
    if (manual) {
      part(oval(0.034, 0.032, 0.037), 0x25282a, 0, length, 0)
      part(new T.CylinderGeometry(0.027, 0.029, 0.005, 24), 0xbdc5c8, 0, length + 0.019, 0)
      part(oval(0.026, 0.009, 0.027), 0x161a20, 0, length + 0.024, 0)
    } else {
      part(pad(0.053, 0.066, 0.071, 0.02), 0x24282c, 0, length - 0.01, 0)
      part(pad(0.055, 0.039, 0.077, 0.015), 0xa5b3be, 0, length + 0.008, 0)
      part(pad(0.05, 0.039, 0.069, 0.014), 0x15191d, 0, length + 0.012, 0)
    }
  })
  const pattern = painted(128, 128, (ctx) => {
    ctx.fillStyle = '#11181f'
    ctx.fillRect(0, 0, 128, 128)
    ctx.fillStyle = ctx.strokeStyle = '#eff6fa'
    ctx.textAlign = 'center'
    ctx.font = 'bold 22px sans-serif'
    if (manual) {
      ctx.lineWidth = 4
      for (const x of [32, 64, 96]) ctx.fillRect(x - 2, 42, 4, 44)
      ctx.fillRect(32, 62, 64, 4)
      ;['1', '3', '5', '2', '4', 'R'].forEach((g, i) => ctx.fillText(g, 32 + (i % 3) * 32, i < 3 ? 38 : 105))
    } else ctx.fillText('AUTO', 64, 74)
  })
  const badge = new T.Mesh(new T.CircleGeometry(0.024, 32), new T.MeshBasicMaterial({ map: pattern }))
  badge.rotation.x = manual ? -1.02 : -Math.PI / 2
  badge.position.set(0, length + 0.033, manual ? 0.016 : 0)
  stick.add(badge)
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
      control: ControlState,
      speed: number,
      ease: number,
    ) {
      if (Math.abs(yaw) > 1.45 || pitch > 0.62) return
      if (aspect !== lastAspect) {
        eye.aspect = lastAspect = aspect
        eye.updateProjectionMatrix()
      }
      eye.position.set(sway, seat + heave, 0)
      eye.rotation.set(pitch, -yaw, 0, 'YXZ')
      column.position.set(0, -layout.wheelDrop, -layout.wheelDepth)
      column.rotation.x = layout.tilt
      updateDisplay(control, Math.round(speed * 3.6))
      const slot = shiftSlot(manual, control)
      stick.rotation.z += (-slot.across * 0.24 - stick.rotation.z) * ease
      stick.rotation.x += (-slot.forward * 0.29 - stick.rotation.x) * ease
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
      display?.material.map?.dispose()
      display?.material.dispose()
      badge.material.dispose()
      pattern.dispose()
      solid.dispose()
      rimMat.dispose()
      leather.dispose()
    },
  }
}
