import { reflectedLayer } from './reflections'
import * as T from 'three'
import { quality } from './quality'
import { course } from './course'
import { instrumentPose } from './instruments'
import { cockpitLayout } from './cockpitLayout'
import { steering } from './steering'
import { cabin } from './cabin'
import { fogColor, panorama, randomSource } from './landscape'
import { mirrors } from './mirrors'
import { tunnelDepth, yardTrack, type Track, type Weather } from '../core/track'
import { hill, type Vehicle, type ControlState } from '../core/vehicle'

const LIGHT = {
  clear: { sun: 4.25, sky: 1.27, tint: 0xffe2b6, top: 0xc4dfff, low: 0x988772, fog: 0.0047, exposure: 0.92 },
  sunset: { sun: 5.2, sky: 1.38, tint: 0xffad69, top: 0xa3ade6, low: 0x886052, fog: 0.0063, exposure: 1.08 },
  rain: { sun: 0.5, sky: 2.5, tint: 0xdfe6ec, top: 0xc8d2da, low: 0x80827a, fog: 0.0095, exposure: 0.86 },
  snow: { sun: 0.7, sky: 2.3, tint: 0xe8eef5, top: 0xdfe6ee, low: 0xb9bfc6, fog: 0.0105, exposure: 0.8 },
  fog: { sun: 0.35, sky: 2.5, tint: 0xeef1f3, top: 0xd5dbdf, low: 0x8c8f88, fog: 0.025, exposure: 0.86 },
  night: { sun: 0.23, sky: 0.59, tint: 0x9db4e0, top: 0x839ac4, low: 0x635b51, fog: 0.0075, exposure: 1.05 },
}
// 물리 좌표 +x는 전방(-Z), +y는 오른쪽(+X).
export function scene(
  canvas: HTMLCanvasElement,
  track: Track | undefined,
  options0: { weather: Weather; sedan: boolean; manual: boolean; examiner: boolean },
) {
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) return null
  const { weather, sedan } = options0,
    look = LIGHT[weather]
  const place = track ?? yardTrack(hill)
  const renderer = new T.WebGLRenderer({ canvas, context })
  const mobile = matchMedia('(pointer: coarse)').matches
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2))
  renderer.info.autoReset = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = look.exposure
  renderer.shadowMap.enabled = weather !== 'night' && weather !== 'fog'
  renderer.shadowMap.type = T.PCFShadowMap
  // 거울과 앞유리가 같은 그림자를 쓰므로 한 프레임에 한 번만 만든다.
  renderer.shadowMap.autoUpdate = false
  const adapt = quality()
  let tier = 0,
    frame = 0
  const world = new T.Scene()
  world.background = new T.Color(fogColor(weather))
  world.fog = new T.FogExp2(fogColor(weather), look.fog)
  const camera = new T.PerspectiveCamera(55, 1, 0.06, mobile ? 350 : 430)
  camera.layers.enable(1)
  const sun = new T.DirectionalLight(look.tint, look.sun),
    toSun = weather === 'sunset' ? new T.Vector3(-8.5, 13, -80) : new T.Vector3(-48, 70, -35)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.026
  sun.shadow.radius=2.4
  const reach = mobile ? 38 : 52
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 230 })
  const hemi = new T.HemisphereLight(look.top, look.low, look.sky)
  world.add(sun, sun.target, hemi)
  const sky = panorama(weather, mobile)
  sky.layers.enable(reflectedLayer)
  world.add(sky)
  // 차체와 유리, 젖은 길에 하늘이 비치게 한다.
  const pmrem = new T.PMREMGenerator(renderer),
    dome = new T.Scene()
  dome.add(sky.clone())
  const env = pmrem.fromScene(dome, 0.02, 1, 600)
  world.environment = env.texture
  world.environmentIntensity = weather === 'night' ? 0.6 : 0.8
  pmrem.dispose()

  const layout = course(world, place, weather, mobile)
  const ground = (x: number, y = 0) => place.height(x, y)
  const shade = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: 0x07121d, opacity: 0.34, transparent: true, depthWrite: false }),
  )
  shade.scale.set(1.15, 2.6, 1)
  world.add(shade)
  const beam = new T.SpotLight(0xfff1d6, 0, 105, 0.65, 0.75, 1.35)
  world.add(beam, beam.target)
  const rain = weather === 'rain' ? rainfall(mobile ? 700 : 1500) : null
  if (rain) world.add(rain)
  const flakes = weather === 'snow' ? snowfall(mobile ? 1100 : 2600) : null
  if (flakes) world.add(flakes)
  const rear = mirrors(renderer, world, canvas, mobile, layout.kit, sedan)
  const inside = cabin(sedan, options0.examiner)
  world.add(inside.root)
  const controls = steering(weather, env.texture, sedan, options0.manual)
  const posture = cockpitLayout(sedan)
  const host = canvas.parentElement!
  let glance = 0
  const driver = canvas.parentElement!.querySelector<HTMLElement>('.driver')
  const glass = canvas.parentElement!.querySelector<HTMLElement>('.glass')
  let lastPose = ''
  let previousV = 0,
    previousYaw = 0,
    last = performance.now(),
    dive = 0,
    roll = 0,
    bump = 0,
    orbitAngle: number | null = null
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    lastPose = ''
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return {
    /** 멈칫하거나 부딪힌 느낌을 준다. */
    jolt(size: number) {
      bump = Math.max(bump, size)
    },
    draw(
      a: Vehicle,
      c: ControlState,
      options: { left: number; right: number; fov: number; reduce: boolean; seat: number; fast: boolean },
      run?: {
        t: number
        s?: number
        phase: number
        help: boolean
        top: boolean
        walk?: 'front' | 'right' | 'rear' | 'left' | null
        actors?: import('../traffic/city').Actor[]
      },
    ) {
      renderer.info.reset()
      const now = performance.now(),
        dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)),
        clock = now / 1000
      last = now
      // 첫 셰이더 컴파일과 탭 복귀 시간을 주행 프레임에 포함하지 않는다.
      const perf = adapt(now)
      canvas.dataset.tier=String(tier)
      if (perf) {
        canvas.dataset.fps = perf.fps.toFixed(1)
        if (tier !== perf.level) {
          tier = perf.level
          sun.castShadow = tier < 1
          if (tier === 2) {
            renderer.setPixelRatio(Math.max(0.75, renderer.getPixelRatio() * 0.7))
            resize()
          }
        }
      }
      const cos = Math.cos(a.yaw),
        sin = Math.sin(a.yaw)
      // 제동하면 앞으로, 돌면 바깥으로 몸이 쏠린다.
      const ease = Math.min(1, dt * 5),
        acc = Math.max(-9, Math.min(5, (a.v - previousV) / dt)),
        turn = Math.max(-6, Math.min(6, (a.v * (a.yaw - previousYaw)) / dt))
      dive += (acc - dive) * ease
      roll += (turn - roll) * ease
      previousV = a.v
      previousYaw = a.yaw
      bump *= Math.exp(-dt * 5)
      const calm = options.reduce ? 0 : 1,
        speed = Math.abs(a.v)
      const idle = a.rpm ? Math.sin(clock * 71) * 0.0005 * Math.max(0.3, 1 - speed / 6) : 0
      const rough =
        (Math.sin(a.x * 3.1 + a.y * 2.3) + Math.sin(a.x * 7.7 - a.y * 5.9) * 0.6) * Math.min(0.0042, speed * 0.00034)
      const jolt = Math.sin(clock * 38) * bump * 0.02
      const seat = options.seat / 100
      const sway = calm * roll * .002
      const heave = calm * (dive * .00065 + rough * .38 + idle)
      const forward = a.base - posture.setback
      const high = ground(a.x + forward * cos, a.y + forward * sin)
      const inspecting = host.dataset.inspect === 'true' && speed < .1 && !run?.top && !run?.walk
      glance += (Number(inspecting) - glance) * (options.reduce ? 1 : 1 - Math.exp(-dt * 15))
      if (Math.abs(glance - Number(inspecting)) < .001) glance = Number(inspecting)
      const yaw = T.MathUtils.degToRad(c.gaze.yaw) * (1 - glance) + posture.glance[0] * glance
      const pitch = T.MathUtils.degToRad(c.gaze.pitch) * (1 - glance) + posture.glance[1] * glance
      camera.position.set(
        a.y + forward * sin - 0.42 * cos,
        high + posture.eye + calm * (rough + idle + dive * 0.004),
        -a.x - forward * cos - 0.42 * sin,
      )
      const fov = options.reduce ? Math.max(45, options.fov - 6) : options.fov
      if (camera.fov !== fov) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
      const lean = calm * (dive * 0.0042 + rough * 0.45 + jolt),
        tilt = calm * roll * 0.0042
      inside.root.position.copy(camera.position)
      inside.root.rotation.set(a.pitch + lean * 0.6, -a.yaw, tilt * 0.6, 'YXZ')
      camera.position.x += sway * cos
      camera.position.z += sway * sin
      camera.position.y += seat + heave
      camera.rotation.set(
        a.pitch - posture.down + pitch + lean,
        -a.yaw - yaw,
        tilt,
        'YXZ',
      )
      const top = !!run?.top,
        walk = run?.walk ?? null
      // 시선이 이동할 때 운전대와 계기판도 실내와 같은 초점 거리로 투영한다.
      const focal = 50 / Math.tan(T.MathUtils.degToRad(fov / 2))
      rear.look(top || walk ? 0 : yaw, top || walk ? 0 : pitch, focal / 50)
      if (driver && glass) {
        const pose = [top, walk, yaw, pitch, focal, seat, sway.toFixed(4), heave.toFixed(4)].join('/')
        if (pose !== lastPose) {
          lastPose = pose
          const panel = instrumentPose(yaw, pitch, sway, seat + heave)
          const away = 'translateX(-300%)'
          driver.style.transform = top || walk ? '' : !panel ? away :
            `translate(${panel.x}cqh,${panel.y}cqh) skewY(${panel.skew}deg) scale(${panel.scale})`
          glass.style.setProperty('--seat-offset', ((seat + heave) * 198).toFixed(2) + 'cqh')
          glass.style.transform = top || walk ? '' : Math.abs(yaw) > 1.28 ? away :
            `translate(${-focal * Math.tan(yaw)}cqh,${focal * (Math.tan(pitch) + seat)}cqh)`
          if (rain || flakes) {
            // 앞유리 윗단과 운전석 쪽 기둥 안쪽에서만 물방울을 그린다.
            const topEdge = Math.max(0, 50 - focal * (.43 - seat * 1.42))
            const side = 50 - (.60 * focal) / camera.aspect
            glass.style.setProperty('--roof', topEdge + 'cqh')
            glass.style.setProperty('--post', side + '%')
          }
        }
      }
      layout.update(a, c, run?.t ?? clock, run?.phase ?? 0, run?.help ?? false, run?.actors)
      if (walk) {
        const targets = { front: 0.25, right: Math.PI / 2, rear: Math.PI - 0.22, left: -Math.PI / 2 - 0.25 }
        const goal = targets[walk]
        if (orbitAngle === null) orbitAngle = goal
        else {
          const delta = Math.atan2(Math.sin(goal - orbitAngle), Math.cos(goal - orbitAngle))
          orbitAngle += delta * Math.min(1, dt * 6.5)
        }
        const midX = a.x + a.base * 0.5 * cos,
          midY = a.y + a.base * 0.5 * sin,
          worldAngle = a.yaw + orbitAngle + Math.sin(clock * 0.55) * 0.035,
          dist = walk === 'left' || walk === 'right' ? 3.85 : 4.55
        const camX = midX + Math.cos(worldAngle) * dist,
          camY = midY + Math.sin(worldAngle) * dist
        camera.position.set(camY, ground(camX, camY) + (walk === 'right' ? 1.18 : 1.56), -camX)
        camera.lookAt(midY, ground(midX, midY) + 0.85, -midX)
      } else {
        orbitAngle = null
        if (top) {
          camera.position.set(a.y, 19 + ground(a.x, a.y), -a.x)
          camera.rotation.set(-Math.PI / 2, -a.yaw, 0, 'YXZ')
        }
      }
      sky.position.copy(camera.position)
      const floor = ground(a.x, a.y)
      shade.position.set(
        a.y + a.base * sin * 0.5,
        floor + 0.044 + a.base * Math.sin(a.pitch) * 0.5,
        -a.x - a.base * cos * 0.5,
      )
      shade.rotation.set(a.pitch - Math.PI / 2, -a.yaw, 0, 'YXZ')
      // 그림자 격자에 맞춰 옮겨야 가장자리가 떨리지 않는다.
      const cell = (reach * 2) / sun.shadow.mapSize.x,
        ahead = reach * 0.62
      const cx = Math.round((a.y + sin * ahead) / cell) * cell,
        cz = Math.round((-a.x - cos * ahead) / cell) * cell
      sun.target.position.set(cx, floor, cz)
      sun.position.copy(sun.target.position).add(toSun)
      renderer.shadowMap.needsUpdate = sun.castShadow
      const enclosed = place.city?.tunnel && run?.s !== undefined ? tunnelDepth(place, run.s) : 0
      sun.intensity = look.sun * (1 - enclosed * 0.92)
      hemi.intensity = look.sky * (1 - enclosed * 0.65) + enclosed * 0.48
      world.environmentIntensity = (weather === 'night' ? 0.6 : weather === 'sunset' ? 0.92 : 0.8) * (1 - enclosed * 0.62)
      if (beam) {
        const on = c.headlight !== 'off' && a.rpm,
          far = c.headlight === 'high',
          scale = weather === 'clear' ? 0.35 + enclosed * 0.85 : 1
        // 안개에서 상향등을 켜면 빛이 되비쳐 앞이 더 안 보인다.
        if (weather === 'fog') (world.fog as T.FogExp2).density = look.fog * (on && far ? 1.5 : on ? 0.92 : 1)
        beam.intensity = on ? (far ? 700 : 320) * scale : 0
        beam.distance = far ? 130 : 62
        const nose = a.base + 1.05
        beam.position.set(a.y + nose * sin, high + 0.95, -a.x - nose * cos)
        const aim = far ? 55 : 21
        beam.target.position.set(a.y + (nose + aim) * sin, high + (far ? 0.6 : -0.35), -a.x - (nose + aim) * cos)
      }
      if (rain) {
        rain.position.set(camera.position.x, camera.position.y - ((clock * 11) % 12), camera.position.z)
        rain.rotation.set(Math.min(0.9, a.v / 13), -a.yaw, 0, 'YXZ')
      }
      if (flakes) {
        flakes.position.set(camera.position.x, camera.position.y - ((clock * 1.5) % 12), camera.position.z)
        flakes.rotation.set(Math.min(1.2, a.v / 5), -a.yaw, Math.sin(clock * 0.4) * 0.12, 'YXZ')
      }
      inside.root.visible = false
      if (!walk && (tier < 3 || frame++ % 2 === 0)) rear.draw(a, floor, options.left, options.right)
      const behind = renderer.info.render.calls
      layout.reflection?.draw(renderer,world,camera,!top && !walk && tier===0 && enclosed===0)
      inside.root.visible = !top && !walk
      rear.body(a, floor, top || !!walk)
      renderer.render(world, camera)
      layout.reflection?.reset()
      if (!walk && !top) {
        const angle = c.steer * Math.PI * (options.fast ? 1 : 3)
        controls.draw(renderer, camera.aspect, yaw, pitch, angle, a.yaw, enclosed, seat, sway, heave, c, speed, options.reduce ? 1 : 1 - Math.exp(-dt * 24))
      }
      if (!walk) rear.composite()
      canvas.dataset.drawCalls = String(renderer.info.render.calls)
      canvas.dataset.mirrorCalls = String(behind)
      canvas.dataset.triangles = String(renderer.info.render.triangles)
    },
    dispose() {
      layout.dispose()
      controls.dispose()
      inside.dispose()
      shade.material.dispose()
      rear.dispose()
      observer.disconnect()
      world.traverse((child) => {
        if (child instanceof T.InstancedMesh) child.dispose()
        if (child instanceof T.Mesh || child instanceof T.LineSegments || child instanceof T.Points) child.geometry.dispose()
      })
      sky.material.map?.dispose()
      sky.material.dispose()
      env.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}
/** 차 둘레에만 내리는 비. 높이 12m짜리 무늬 두 벌을 이어 끝없이 떨어지게 한다. */
function rainfall(count: number) {
  const random = randomSource(3),
    p: number[] = []
  for (let i = 0; i < count; i++) {
    const angle = random() * 6.283,
      r = 1.6 + Math.sqrt(random()) * 16,
      y = random() * 12
    for (const lift of [0, 12]) {
      const x = Math.cos(angle) * r,
        z = Math.sin(angle) * r
      p.push(x, y + lift - 6, z, x, y + lift - 5.62, z)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const lines = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({ color: 0xdce6ee, transparent: true, opacity: 0.3, depthWrite: false }),
  )
  lines.frustumCulled = false
  return lines
}
/** 느리게 흩날리는 눈 */
function snowfall(count: number) {
  const random = randomSource(8),
    p: number[] = []
  for (let i = 0; i < count; i++) {
    const angle = random() * 6.283,
      r = 1.8 + Math.sqrt(random()) * 17,
      y = random() * 12
    for (const lift of [0, 12]) p.push(Math.cos(angle) * r, y + lift - 6, Math.sin(angle) * r)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const points = new T.Points(
    geo,
    new T.PointsMaterial({ color: 0xffffff, size: 0.055, transparent: true, opacity: 0.85, depthWrite: false, alphaMap: flake() }),
  )
  points.frustumCulled = false
  return points
}
function flake() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const ctx = canvas.getContext('2d')!,
    g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.5, '#aaa')
  g.addColorStop(1, '#000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  return new T.CanvasTexture(canvas)
}
