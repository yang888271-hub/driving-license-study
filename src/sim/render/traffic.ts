import { reflectedLayer } from './reflections'
import * as T from 'three'
import { tunnelDepth, type Point, type Track, type Weather } from '../core/track'
import type { Actor, Look } from '../traffic/city'
import { contactShadows } from './contact'
import { models } from './models'

const PAINT = [0xe8eaec, 0x2d3238, 0x9aa3ab, 0x1f3f6b, 0x638192, 0x7a1f22, 0xb9bfc4, 0x4a5a4c]
const CLOTHES = [0x2f4b6e, 0xb8463a, 0x3d3f45, 0x6a7f55, 0xd0a23f, 0x7b5a86, 0xe6e4de, 0x37636b]
export type Extra = { look: Look; at: Point; color: number; ground?: number }
export type Person = { at: Point; tone: number; walk?: boolean; sit?: boolean; scale?: number }

export function trafficView(world: T.Scene, track: Track, weather: Weather, mobile: boolean, halo: T.Texture) {
  const kit = models(),
    contact = contactShadows(world)
  const fleets = new Map<Look, { mesh: T.InstancedMesh; n: number; close: number }>()
  const cloth = new T.MeshLambertMaterial(),
    limb = new T.CapsuleGeometry(0.5, 1, 3, 8),
    ball = new T.SphereGeometry(0.5, 12, 10)
  const limbs = new T.InstancedMesh(limb, cloth, 330),
    heads = new T.InstancedMesh(ball, cloth, 130)
  const glowMat = new T.MeshBasicMaterial({ toneMapped: false }),
    glows = new T.InstancedMesh(new T.BoxGeometry(), glowMat, 80)
  for (const m of [limbs, heads, glows]) {
    m.frustumCulled = false
    m.layers.enable(reflectedLayer)
    m.castShadow = m !== glows
    world.add(m)
  }
  // 광원마다 별도 조명을 추가하지 않고 전조등의 번짐과 노면 빛을 한 번에 그린다.
  const beams = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: halo,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      toneMapped: false,
    }),
    64,
  )
  beams.frustumCulled = false
  beams.renderOrder = 2
  world.add(beams)
  let beamCount = 0
  function fleet(look: Look) {
    if (!fleets.has(look)) {
      const mesh = new T.InstancedMesh(kit.get(look).geo, kit.skin, 14)
      mesh.geometry.setAttribute(
        'travel',
        new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1),
      )
      mesh.receiveShadow = true
      mesh.layers.enable(reflectedLayer)
      world.add(mesh)
      fleets.set(look, { mesh, n: 0, close: Infinity })
    }
    return fleets.get(look)!
  }
  const root = new T.Object3D(),
    part = new T.Object3D(),
    matrix = new T.Matrix4(),
    color = new T.Color()
  let nLimb = 0,
    nHead = 0,
    nGlow = 0,
    eye = { x: 0, y: 0 }
  function pose(p: Point, h: number) {
    root.position.set(p.y, h, -p.x)
    root.rotation.y = -p.yaw
    root.updateMatrix()
  }
  function place(
    mesh: T.InstancedMesh,
    i: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    tint: number,
    lean = 0,
  ) {
    part.position.set(x, y, z)
    part.rotation.set(lean, 0, 0)
    part.scale.set(w, h, l)
    part.updateMatrix()
    mesh.setMatrixAt(i, matrix.multiplyMatrices(root.matrix, part.matrix))
    mesh.setColorAt(i, color.set(tint))
  }
  function car(look: Look, p: Point, tint: number, h = 0, travel = 0) {
    const f = fleet(look)
    const away = Math.hypot(p.x - eye.x, p.y - eye.y)
    if (f.n >= 14 || (mobile && away > 260)) return
    const len = kit.get(look).length
    if (away < 110) {
      contact.add(p, h + 0.027, look === 'bike' ? 1.35 : 3.55, len * 1.42, 0.32)
      contact.add(p, h + 0.029, look === 'bike' ? 0.82 : 2.35, len * 1.06, 0.7)
    }
    f.close = Math.min(f.close, away)
    pose(p, h)
    f.mesh.setMatrixAt(f.n, root.matrix)
    f.mesh.geometry.attributes.travel.setX(f.n, travel)
    f.mesh.setColorAt(f.n++, color.set(tint))
  }
  function glow(x: number, y: number, z: number, w: number, h: number, tint: number) {
    if (nGlow < 80) place(glows, nGlow++, x, y, z, w, h, 0.05, tint)
  }
  function person(p: Person, t: number, h = 0) {
    if (nLimb + 8 > 330) return
    pose(p.at, h)
    contact.add(p.at, h + 0.024, 0.99, 0.8, 0.47)
    const { tone } = p,
      top = CLOTHES[tone % 8],
      legs = [0x23272f, 0x39424f, 0x5b5145][tone % 3],
      swing = p.walk ? Math.sin(t * 7 + tone) * 0.5 : 0,
      size = p.scale ?? 0.94 + (tone % 5) * 0.03
    const y = (v: number) => (v - (p.sit ? 0.36 : 0)) * size
    for (const side of [-1, 1]) {
      const a = swing * side
      if (p.sit) {
        place(limbs, nLimb++, side * 0.1, 0.52, -0.2, 0.15, 0.26, 0.15, legs, 1.45)
        place(limbs, nLimb++, side * 0.1, 0.25, -0.43, 0.13, 0.24, 0.13, legs)
      } else place(limbs, nLimb++, side * 0.09, y(0.43), -Math.sin(a) * 0.3, 0.15, 0.43, 0.16, legs, a)
      place(limbs, nLimb++, side * 0.235, y(1.12), Math.sin(a) * 0.2, 0.1, 0.33, 0.1, top, -a * 0.8)
    }
    place(limbs, nLimb++, 0, y(1.13), 0, 0.37, 0.36, 0.24, top)
    place(heads, nHead++, 0, y(1.6), 0, 0.2, 0.25, 0.22, [0xe0b18e, 0xd29f7a, 0xeac3a2][tone % 3])
    place(heads, nHead++, 0, y(1.645), 0.022, 0.222, 0.22, 0.23, tone % 4 === 3 ? 0x6b4a2f : 0x1d1916)
  }
  return {
    kit,
    contact,
    draw(actors: Actor[], t: number, from: { x: number; y: number }, extras: Extra[] = [], crowd: Person[] = []) {
      contact.reset()
      eye = from
      nLimb = nHead = nGlow = beamCount = 0
      for (const f of fleets.values()) {
        f.n = 0
        f.close = Infinity
      }
      for (const e of extras) car(e.look, e.at, e.color, e.ground)
      for (const p of crowd) person(p, t)
      for (const [i, a] of actors.entries()) {
        const p = track.at(a.s, a.d)
        if (a.kind === 'person') {
          const side = a.dash ? -1 : 1
          person(
            {
              at: { ...p, yaw: p.yaw + (side * Math.PI) / 2 },
              tone: a.tone ?? i,
              walk: true,
              scale: a.dash ? 0.76 : undefined,
            },
            a.dash ? t * 1.7 : t,
          )
          // 아이보다 먼저 굴러 나온 공
          if (a.dash)
            place(heads, nHead++, 0, 0.13 + Math.abs(Math.sin(t * 6)) * 0.12, -1.7, 0.25, 0.25, 0.25, 0xf2c230)
          continue
        }
        if (a.cross) p.yaw += (a.cross * Math.PI) / 2
        else if (a.v < 0 || (!a.v && a.d < 0)) p.yaw += Math.PI
        const look = a.kind === 'bus' ? 'bus' : a.kind === 'ambulance' ? 'ambulance' : (a.look ?? 'sedan')
        const distance = a.cross ? a.d * a.cross : a.v < 0 || (!a.v && a.d < 0) ? -a.s : a.s
        car(
          look,
          p,
          look === 'bus' ? 0xf2b31c : look === 'ambulance' ? 0xffffff : PAINT[(a.tone ?? i) % 8],
          0,
          distance,
        )
        const { length } = kit.get(look),
          half = look === 'bike' ? 0 : 0.68,
          flash = Math.floor(t * 4) % 2
        const passenger = look === 'sedan' || look === 'suv'
        const raised = look === 'suv' ? 0.22 : 0
        const front = passenger ? 2.405 : length / 2 + 0.05
        const rear = passenger ? 2.39 : length / 2 + 0.05
        const lampHeight = passenger ? 0.7 + raised : look === 'bike' ? 0.7 : look === 'truck' ? 0.76 : 0.8
        if (a.braking) {
          for (const side of half ? [-1, 1] : [0]) glow(side * half, lampHeight + 0.05, rear, 0.3, 0.105, 0xff2a1c)
          if (passenger) glow(0, 1.345 + raised * 1.3, raised ? 1.75 : 1.05, 0.36, 0.035, 0xff3424)
        }
        if (weather !== 'clear' || tunnelDepth(track, a.s) > 0.15)
          for (const side of half ? [-1, 1] : [0]) {
            if ((weather === 'night' || weather === 'rain') && beamCount + 2 <= beams.instanceMatrix.count) {
              const night = weather === 'night'
              place(
                beams,
                beamCount++,
                side * half,
                lampHeight,
                -front - 0.04,
                1.35,
                0.9,
                1,
                night ? 0xffefcd : 0x898a81,
              )
              place(
                beams,
                beamCount++,
                side * half,
                0.033,
                -front - 4,
                3.6,
                10,
                1,
                night ? 0x82775b : 0x413d34,
                -Math.PI / 2,
              )
            }
            glow(side * half, lampHeight, -front, 0.245, 0.066, 0xfff6dc)
            if (!a.braking) glow(side * half, lampHeight + 0.05, rear, 0.29, 0.055, 0x9c1712)
          }
        if (look === 'ambulance') {
          glow(-0.4, 2.33, -0.4, 0.6, 0.14, flash ? 0xff2020 : 0x5b1114)
          glow(0.4, 2.33, -0.4, 0.6, 0.14, flash ? 0x5b1114 : 0xff2020)
        }
        if (look === 'bus') {
          // 어린이가 타고 내릴 때의 적색 점멸등
          glow(-0.75, 2.6, length / 2 + 0.05, 0.26, 0.17, flash ? 0xff2020 : 0x5b1114)
          glow(0.75, 2.6, length / 2 + 0.05, 0.26, 0.17, flash ? 0x5b1114 : 0xff2020)
        }
      }
      contact.finish(from)
      for (const [m, n] of [
        ...[...fleets.values()].map((f) => [f.mesh, f.n] as const),
        [limbs, nLimb],
        [heads, nHead],
        [glows, nGlow],
        [beams, beamCount],
      ] as const) {
        m.count = n
        m.visible = n > 0
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
      }
      // 화면과 거울 밖의 차, 그림자가 닿지 않는 먼 차는 그리지 않는다.
      for (const { mesh, n, close } of fleets.values()) {
        if (n) {
          mesh.geometry.attributes.travel.needsUpdate = true
          mesh.computeBoundingSphere()
        }
        mesh.castShadow = close < 75
      }
    },
    dispose() {
      beams.geometry.dispose()
      beams.material.dispose()
      beams.dispose()
      contact.dispose()
      kit.dispose()
      for (const f of fleets.values()) f.mesh.dispose()
      for (const x of [limbs, heads, glows, cloth, limb, ball, glowMat]) x.dispose()
    },
  }
}
