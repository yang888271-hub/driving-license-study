import { trafficView, type Extra, type Person } from './traffic'
import type { Actor } from '../traffic/city'
import * as T from 'three'
import { offset, path, signal, type Track, type Point, type Weather } from '../core/track'
import type { Vehicle, ControlState } from '../core/vehicle'
import { batcher, painted, surfaces, type Surface } from './materials'
import { plants } from './plants'
import { buildings } from './buildings'
import { randomSource } from './landscape'

const FONT = '"Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
const asphalt = 0x62646a,
  white = 0xeceeee,
  yellow = 0xf0ae1c,
  concrete = 0xb4b6b3,
  steel = 0x8d959b
const surfaceOf: Record<number, Surface> = {
  [asphalt]: 'asphalt',
  0xa4574c: 'asphalt',
  [white]: 'paint',
  [yellow]: 'paint',
  [concrete]: 'concrete',
  0xa9a49c: 'paving',
  0xb98f7c: 'paving',
}

export function course(world: T.Scene, track: Track, weather: Weather, mobile: boolean) {
  const { at, length, stop, cross, data } = track
  const night = weather === 'night',
    dusk = weather === 'sunset',
    lit = night || dusk,
    snow = weather === 'snow'
  const ground = (p: { x: number; y: number }) => track.height(p.x, p.y)
  const skin = surfaces(weather,!!track.city,mobile),
    flora = plants(mobile, snow),
    cube = new T.BoxGeometry(),
    tube = new T.CylinderGeometry(0.5, 0.5, 1, 10),
    random = randomSource(4127)
  // 먼 곳은 통째로 건너뛰도록 200m씩 나눠 묶는다. 나란히 달리는 길이 묶음의 경계에 걸리지 않게
  // 경계에서 35m 안에 드는 도로가 가장 적은 만큼 민다.
  const size = mobile ? 340 : 200
  const line = Array.from({ length: Math.ceil(length / 10) }, (_, i) => at(i * 10))
  const slide = (axis: 'x' | 'y') => {
    const near = (shift: number) =>
      line.filter((p) => Math.abs(((((p[axis] + shift) % size) + size) % size) - size / 2) > size / 2 - 35).length
    return Array.from({ length: size / 10 }, (_, i) => i * 10).reduce((a, b) => (near(b) < near(a) ? b : a))
  }
  const slip = [slide('x'), slide('y')]
  const cell = (p: { x: number; y: number }) => Math.floor((p.x + slip[0]) / size) + ',' + Math.floor((p.y + slip[1]) / size)
  const chunks = new Map<string, ReturnType<typeof batcher>>()
  const chunk = (p: { x: number; y: number }) => {
    const key = cell(p)
    if (!chunks.has(key)) chunks.set(key, batcher(world))
    return chunks.get(key)!
  }
  function put(geo: T.BufferGeometry, mat: T.Material, p: Point, h: number, size: number[], color: number, cast = false, pitch = 0, spin = 0) {
    const obj = new T.Object3D()
    obj.position.set(p.y, ground(p) + h, -p.x)
    obj.rotation.set(pitch, -p.yaw + spin, 0, 'YXZ')
    obj.scale.set(size[0], size[1], size[2])
    obj.updateMatrix()
    chunk(p).add(geo, mat, obj.matrix, color, cast)
  }
  function box(p: Point, w: number, l: number, color: number, h = 0.01, t = 0.012, pitch = 0) {
    const kind = surfaceOf[color] ?? 'plain'
    put(cube, skin.materials[kind], p, h, [w, t, l], color, t > 0.3, pitch)
  }
  const pole = (p: Point, r: number, h: number, color = steel, base = 0) =>
    put(tube, skin.materials.plain, p, base + h / 2, [r * 2, h, r * 2], color, true)
  function tree(p: Point, size: number, tall = false) {
    const floor=track.city?.14:-.117
    fleet.contact.fixed(p,floor,size*.95,size*.88,.39)
    fleet.contact.fixed(p,floor+.002,1.35,1.25,.56)
    const spin = random() * 6.3,
      hue = new T.Color().setHSL(0.2 + random() * 0.07, 0.24, 0.72 + random() * 0.16).getHex()
    const scale = [size * (tall ? 1.23 : 1.36), size, size * (tall ? 1.23 : 1.36)]
    put(tall ? flora.tall : flora.round[random() > 0.5 ? 1 : 0], flora.leaves, p, 0, scale, hue, true, 0, spin)
    put(flora.trunk, flora.bark, p, 0, scale, 0x5d4c3d, true, 0, spin)
  }
  const thicket = (p: Point, size: number) =>
    put(flora.far, flora.leaves, p, -size * 0.32, [size * 1.35, size, size * 1.35], 0xb4c49a, false, 0, random() * 6)

  const extraMeshes: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = []
  function panel(p: Point, w: number, h: number, y: number, draw: (c: CanvasRenderingContext2D) => void, px = 512, flat = false) {
    const map = painted(px, Math.round((px * h) / w), draw)
    map.wrapS = map.wrapT = T.ClampToEdgeWrapping
    const shade = night ? 0.5 : weather === 'clear' ? 0.94 : 0.74
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true, color: new T.Color(shade, shade, shade) }),
    )
    mesh.position.set(p.y, ground(p) + y, -p.x)
    mesh.rotation.set(flat ? -Math.PI / 2 : 0, -p.yaw, 0, 'YXZ')
    mesh.layers.set(1)
    mesh.userData.reach = Math.max(110, w * 16)
    world.add(mesh)
    extraMeshes.push(mesh)
    return mesh
  }
  function label(s: number, d: number, text: string, flat = false) {
    const p = at(s, d)
    if (flat) {
      panel(p, 2, 1.8, 0.035, (ctx) => {
        ctx.fillStyle = 'rgba(240,242,242,.9)'
        ctx.font = `bold 170px ${FONT}`
        ctx.textAlign = 'center'
        ctx.setTransform(1, 0, 0, 1.6, 0, -120)
        ctx.fillText(text, 256, 270, 480)
      }, 512, true)
      return
    }
    // 둥근 규제표지: "최고 50", "보호 30", "최저 20"
    const [kind, num] = text.split(' ')
    const speed = /^(최고|최저|보호)$/.test(kind)
    pole(p, 0.038, speed ? 2.9 : 2.5)
    const face = offset(p, -0.06, 0)
    if (speed) {
      panel(face, 0.8, 0.8, 2.6, (ctx) => {
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(128, 128, 124, 0, 7)
        ctx.fill()
        ctx.lineWidth = 30
        ctx.strokeStyle = kind === '최저' ? '#1f5fb4' : '#cf1f26'
        ctx.beginPath()
        ctx.arc(128, 128, 104, 0, 7)
        ctx.stroke()
        ctx.fillStyle = '#16181b'
        ctx.font = `bold 116px ${FONT}`
        ctx.textAlign = 'center'
        ctx.fillText(num, 128, 170)
        if (kind === '최저') ctx.fillRect(76, 184, 104, 9)
      }, 256)
      panel(face, 0.94, 0.3, 1.98, (ctx) => {
        ctx.fillStyle = kind === '보호' ? '#f6c21b' : '#f4f5f5'
        ctx.fillRect(0, 0, 256, 82)
        ctx.strokeStyle = '#24272b'
        ctx.lineWidth = 6
        ctx.strokeRect(3, 3, 250, 76)
        ctx.fillStyle = '#16181b'
        ctx.font = `bold 44px ${FONT}`
        ctx.textAlign = 'center'
        ctx.fillText(kind === '보호' ? '어린이보호구역' : kind + '속도', 128, 57, 236)
      }, 256)
    } else if (text === '일시정지')
      panel(face, 0.95, 0.95, 2.5, (ctx) => {
        for (const [r, color] of [
          [127, '#fff'],
          [118, '#c81e24'],
        ] as const) {
          ctx.fillStyle = color
          ctx.beginPath()
          for (let i = 0; i < 8; i++) ctx.lineTo(128 + r * Math.cos((i + 0.5) * 0.7854), 128 + r * Math.sin((i + 0.5) * 0.7854))
          ctx.fill()
        }
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.font = `bold 62px ${FONT}`
        ctx.fillText('정지', 128, 128)
        ctx.font = 'bold 46px sans-serif'
        ctx.fillText('STOP', 128, 180)
      }, 256)
    else
      panel(face, 1.7, 0.68, 2.24, (ctx) => {
        ctx.fillStyle = '#17508f'
        ctx.beginPath()
        ctx.roundRect(0, 0, 512, 205, 24)
        ctx.fill()
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 8
        ctx.beginPath()
        ctx.roundRect(12, 12, 488, 181, 17)
        ctx.stroke()
        ctx.fillStyle = '#fff'
        ctx.font = `bold 92px ${FONT}`
        ctx.textAlign = 'center'
        ctx.fillText(text, 256, 136, 450)
      })
  }
  const lights: { s: number; red: T.MeshBasicMaterial; green: T.MeshBasicMaterial }[] = []
  const signals: { group: T.Group; at: Point }[] = []
  const bulbs: { dispose(): void }[] = []
  const bulb = new T.CircleGeometry(0.17, 20),
    halo = painted(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,.95)')
      g.addColorStop(0.3, 'rgba(255,255,255,.28)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 64, 64)
    })
  function junction(s: number) {
    const city = !!track.city
    box(at(s, city ? 1.75 : 0), city ? 7 : 3, 0.3, white, 0.025)
    for (let i = -4.25; i < (city ? 5.25 : 1.5); i += 0.9) box(at(s + 3, i + 0.2), 0.45, 2.4, white, 0.028)
    // 가로형 4색등: 적, 황, 좌회전, 녹
    const center = at(s + 6, city ? 1.75 : 0),
      base = at(s + 6, city ? 6 : 2.3)
    pole(base, 0.1, 5.1, 0x6b7378)
    put(tube, skin.materials.plain, base, 0.15, [0.5, 0.3, 0.5], concrete, true)
    const span = city ? 5.4 : 2.9
    put(cube, skin.materials.plain, at(s + 6, (city ? 6 : 2.3) - span / 2), 4.92, [span, 0.11, 0.11], 0x6b7378, true)
    put(cube, skin.materials.plain, center, 4.5, [1.98, 0.56, 0.2], 0x14171a, true)
    for (let i = 0; i < 4; i++)
      put(tube, skin.materials.plain, offset(center, -0.17, -0.72 + i * 0.48), 4.63, [0.42, 0.03, 0.24], 0x0c0e10)
    const group = new T.Group()
    world.add(group)
    signals.push({ group, at: center })
    function lamp(i: number, dim?: number) {
      const q = offset(center, -0.115, -0.72 + i * 0.48)
      const mat = new T.MeshBasicMaterial({ color: dim ?? 0xffffff, toneMapped: false })
      const disc = new T.Mesh(bulb, mat)
      disc.position.set(q.y, 4.5, -q.x)
      disc.rotation.y = -q.yaw
      disc.layers.set(1)
      group.add(disc)
      bulbs.push(mat)
      if (dim) return mat
      const glow = new T.Sprite(
        new T.SpriteMaterial({ map: halo, blending: T.AdditiveBlending, depthWrite: false, opacity: night ? 0.9 : 0.45 }),
      )
      glow.material.color = mat.color
      glow.position.copy(disc.position)
      glow.scale.setScalar(night ? 1.9 : 1.1)
      glow.layers.set(1)
      group.add(glow)
      bulbs.push(glow.material)
      return mat
    }
    lights.push({ s, red: lamp(0), green: lamp(3) })
    lamp(1, 0x3a2f12)
    lamp(2, 0x12301c)
  }
  /** 정지선 앞의 바퀴 자국과 보수 흔적 */
  function wear(p: Point, w: number, l: number, alpha: number) {
    const mesh = panel(p, w, l, 0.017, (ctx) => {
      const { width: cw, height: ch } = ctx.canvas
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(18,18,20,${random() * alpha})`
        const x = (random() + random()) / 2
        ctx.fillRect(x * cw, random() * ch, 1 + random() * 4, 6 + random() * 40)
      }
    }, 64, true)
    mesh.renderOrder = 1
  }
  const pools: T.Matrix4[] = []
  const lampPositions: number[] = []
  function streetlight(p: Point, side: number) {
    pole(p, 0.075, 8.2, 0x70787d)
    const arm = offset(p, 0, -side * 1.1),
      head = offset(p, 0, -side * 2.1)
    put(cube, skin.materials.plain, arm, 8.15, [2.3, 0.08, 0.09], 0x70787d, true)
    put(cube, lit ? lampOn : skin.materials.plain, head, 8.08, [0.62, 0.1, 0.24], lit ? 0xffe3b0 : 0xd7dadb)
    if (lit) {
      lampPositions.push(head.y, ground(head) + 7.98, -head.x)
      const spot = offset(p, 0, -side * 2.6)
      pools.push(
        new T.Matrix4().compose(
          new T.Vector3(spot.y, ground(spot) + 0.045, -spot.x),
          new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)),
          new T.Vector3(night ? 17 : 12, night ? 17 : 12, 1),
        ),
      )
    }
  }
  const icePattern = snow
    ? painted(256, 256, (ctx) => {
        ctx.clearRect(0, 0, 256, 256)
        ctx.fillStyle = 'rgba(88,116,138,.55)'
        ctx.fillRect(0, 0, 256, 256)
        for (let i = 0; i < 70; i++) {
          const x = random() * 256,
            y = random() * 256,
            r = 14 + random() * 34
          const g = ctx.createRadialGradient(x, y, 1, x, y, r)
          g.addColorStop(0, 'rgba(70,92,108,.62)')
          g.addColorStop(1, 'rgba(70,92,108,0)')
          ctx.fillStyle = g
          ctx.fillRect(0, 0, 256, 256)
        }
        // 가장자리는 눈 속으로 옅어진다.
        const edge = ctx.createLinearGradient(0, 0, 0, 256)
        for (const [at, alpha] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) edge.addColorStop(at, `rgba(0,0,0,${alpha})`)
        ctx.globalCompositeOperation = 'destination-in'
        ctx.fillStyle = edge
        ctx.fillRect(0, 0, 256, 256)
      })
    : null
  const iceMat = new T.MeshStandardMaterial({
    map: icePattern,
    transparent: true,
    roughness: 0.08,
    metalness: 0.1,
    envMapIntensity: 0.5,
    depthWrite: false,
  })
  const lampOn = new T.MeshBasicMaterial({ toneMapped: false })

  // 바닥
  const land = new T.Mesh(new T.PlaneGeometry(9000, 9000), skin.materials.grass.clone())
  land.material.onBeforeCompile = skin.materials.grass.onBeforeCompile
  land.material.customProgramCacheKey = () => 'land'
  ;(land.material as T.MeshLambertMaterial).color.multiply(new T.Color(snow ? 0xf2f6fb : track.city ? 0x666d51 : 0x5d743f))
  land.rotation.x = -Math.PI / 2
  land.position.y = -0.13
  land.receiveShadow = true
  world.add(land)

  const block = buildings(world, weather, mobile, cell)
  const fleet = trafficView(world, track, weather, mobile, halo)
  const extras: Extra[] = [],
    crowd: Person[] = []
  let loop: ReturnType<typeof path> | null = null
  const bay = data.parking
  const city = track.city
  if (city) {
    const last = track.narrow!
    const tunnel = city.tunnel as [number, number] | undefined
    const insideTunnel = (s: number, pad = 0) => !!tunnel && s >= tunnel[0] - pad && s <= tunnel[1] + pad
    const crossing = (s: number, room: number) =>
      city.signals.some((u) => Math.abs(s - u - 8) < room) || Math.abs(s - city.crossing - 8) < room
    // 다른 구간의 도로와 겹치는 자리에는 건물을 세우지 않는다.
    const road = track.parts.flatMap((q) =>
      Array.from({ length: Math.ceil((q.end - q.start) / 6) }, (_, i) => ({ q, ...at(q.start + i * 6, -1.75) })),
    )
    const vacant = (p: Point, own: unknown, deep: number, long: number) =>
      road.every((r) => r.q === own || Math.hypot(r.x - p.x, r.y - p.y) > Math.hypot(deep, long) / 2 + 11)
    for (const q of track.parts) {
      const step = q.k ? 0.5 : 5
      for (let s = q.start; s < q.end; s += step) {
        const span = Math.min(q.end - s, step),
          mid = s + span / 2
        const wide = q.k ? span * 2.15 : span + 0.02
        const strip = (d: number, w: number, color: number, h = 0.01, t = 0.016) =>
          box(at(mid, d), w, wide, color, h, t)
        const narrow = last(mid)
        const school = mid >= city.zone[0] && mid < city.zone[1]
        const covered = insideTunnel(mid)
        strip(narrow ? 1.75 : -1.75, narrow ? 7 : 14.4, covered ? 0x56595e : school ? 0xa4574c : asphalt, -0.06, 0.12)
        if (snow && !q.k && !covered)
          // 바퀴가 지나가 드러난 길
          for (const lane of narrow ? [0, 3.5] : [-7, -3.5, 0, 3.5])
            for (const side of [-0.78, 0.78]) strip(lane + side, 0.5, 0x5c5f62, 0.004)
        if (q.angle !== -180) {
          strip(-1.87, 0.12, yellow)
          strip(-1.63, 0.12, yellow)
        }
        if (!q.k && (covered || Math.floor(s / 5) % 2 === 0)) strip(1.75, 0.12, white)
        strip(5.25, 0.14, white)
        if (!narrow) {
          strip(-8.75, 0.14, white)
          if (!q.k && (covered || Math.floor(s / 5) % 2 === 0)) strip(-5.25, 0.12, white)
        }
        if (q.angle === -180) continue
        if (covered) {
          // 터널 내부 타일 측벽, 점검 보행로, 아치형 천장과 연속 터널등
          for (const [dWall, dWalk, reflect] of [[6.45, 5.88, 0xff942e], [-9.95, -9.38, 0xf2f4f7]] as const) {
            put(cube, skin.materials.concrete, at(mid, dWalk), 0.16, [0.95, 0.34, wide], 0x93979a, false)
            put(cube, skin.materials.concrete, at(mid, dWall), 1.45, [0.36, 2.9, wide], 0xd5d7d2, false)
            put(cube, skin.materials.concrete, at(mid, dWall), 4.05, [0.42, 2.35, wide], 0x43484f, false)
            if (Math.floor(s / 5) % 2 === 0)
              put(cube, lampOn, at(mid, dWall - Math.sign(dWall) * 0.2), 0.92, [0.04, 0.12, 0.55], reflect)
          }
          for (const [dHaunch, tilt] of [[5.1, -0.58], [-8.6, 0.58]] as const) {
            const arch = new T.Object3D()
            const hp = at(mid, dHaunch)
            arch.position.set(hp.y, ground(hp) + 5.75, -hp.x)
            arch.rotation.set(0, -hp.yaw, tilt, 'YXZ')
            arch.scale.set(3.4, 0.36, wide)
            arch.updateMatrix()
            chunk(hp).add(cube, skin.materials.concrete, arch.matrix, 0x31363d, true)
          }
          put(cube, skin.materials.concrete, at(mid, -1.75), 6.58, [11.6, 0.42, wide], 0x282c32, true)
          put(cube, skin.materials.grass, at(mid, -1.75), 7.15, [18.2, 0.8, wide], snow ? 0xe9eef4 : 0x62734c, true)
          if (Math.floor(s / 5) % 2 === 0) {
            for (const dLamp of [1.75, -5.25]) {
              put(cube, lampOn, at(mid, dLamp), 6.32, [0.32, 0.09, 2.4], 0xffe2ad)
              const lp = at(mid, dLamp)
              pools.push(
                new T.Matrix4().compose(
                  new T.Vector3(lp.y, ground(lp) + 0.04, -lp.x),
                  new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)),
                  new T.Vector3(9.5, 9.5, 1),
                ),
              )
            }
          }
          if (Math.floor(s / 5) % 8 === 4)
            put(cube, lampOn, at(mid, 6.24), 1.45, [0.05, 0.42, 0.9], 0x3df08c)
          continue
        }
        // 연석과 보도
        const open = crossing(mid, 7.5)
        if (!open) {
          strip(5.62, 0.2, concrete, 0.05, 0.2)
          strip(7.7, 4, school ? 0xb98f7c : 0xa9a49c, 0.03, 0.2)
          if (narrow) strip(-1.98, 0.2, concrete, 0.05, 0.2)
          else {
            strip(-9.1, 0.2, concrete, 0.05, 0.2)
            strip(-11.2, 4, school ? 0xb98f7c : 0xa9a49c, 0.03, 0.2)
          }
        }
        if (q.k || mid - q.start < 14 || q.end - mid < 14 || crossing(mid, 17) || insideTunnel(mid, 16)) continue
        const n = Math.floor((s - q.start) / 5)
        const sides = narrow ? [1] : [1, -1]
        for (const side of sides) {
          const edge = side > 0 ? 0 : -3.5
          // 연석 배수구, 보행 유도 블록과 도로 보수 흔적
          strip(edge+side*8.12,.31,0xd3ae61,.135,.008)
          if(n%4===2){
            const drain=at(mid,edge+side*5.415)
            box(drain,.19,.84,0x24272a,.008,.012)
            for(let i=-4;i<=4;i++)
              box(offset(drain,i*.085,0),.19,.027,0x737577,.017,.008)
          }
          if(!snow&&n%11===(side===1?2:6)){
            const lid=at(mid,edge+side*3.26)
            put(tube,skin.materials.plain,lid,.006,[.74,.009,.74],0x292a2c)
            put(tube,skin.materials.plain,lid,.013,[.66,.008,.66],0x525257)
            for(let i=-3;i<=3;i++)box(offset(lid,i*.07,0),.48-i*i*.018,.023,0x35353a,.019,.005)
          }
          if (n % 3 === (side>0?1:0)) {
            const bed=at(mid,edge+side*6.92)
            box(bed,1.45,3.6,0x463932,.139,.024)
            for(const r of [-.77,.77]) box(offset(bed,0,r),.09,3.76,concrete,.18,.14)
            for(const f of [-1.84,1.84])box(offset(bed,f,0),1.61,.09,concrete,.18,.14)
            tree(bed,7.3+random()*3.4,n%12===5)
            for(const f of [-1.17,1.17])put(flora.far,flora.leaves,offset(bed,f,0),-.39,[1.78,1.22,1.52],0xafcb78,false,0,mid+f)
          }
          if (n % 8 === 3) streetlight(at(mid, edge + side * 6.1), side)
          if (n % 13 === 6) {
            // 분전함과 쓰레기통
            put(cube, skin.materials.plain, at(mid, edge + side * 8.9), 0.75, [0.5, 1.25, 0.9], 0x6f7f76, true)
          }
          if (school) {
            box(at(mid, edge + side * 5.95), 0.05, 5, 0xe9b91d, 0.95, 0.07)
            box(at(mid, edge + side * 5.95), 0.05, 5, 0xe9b91d, 0.55, 0.07)
            pole(at(s, edge + side * 5.95), 0.045, 1.02, 0xe9b91d)
          }
          if (n % 5 === 2 && mid - q.start > 24 && q.end - mid > 24) {
            const deep = 11 + random() * 6,
              long = 19 + random() * 4.5,
              floors = 3 + Math.floor(random() ** 1.6 * 9),
              p = at(mid, edge + side * (10.4 + deep / 2)),
              style = (['brick', 'tile', 'glass', 'tile', 'brick'] as const)[Math.floor(random() * 5)]
            if (vacant(p, q, deep, long)) {
              block.block(p, deep, long, 4.1 + floors * 3.2, style, 0)
              const front=offset(p,0,-side*(deep*.5+.32))
              fleet.contact.fixed(front,.15,4.2,long*1.22,.52)
              box(front,.92,long,0x373b42,4.19,.22)
              for(let f=-long/2;f<=long/2;f+=long/4)box(offset(front,f,side*.18),.35,.36,0x555b61,2.05,4.1)
              // 모서리 기둥과 층별 차양을 입체적으로 돌출한다.
              const glazed=style==='glass'
              const rim=glazed?0x495463:style==='brick'?0xc6b5a1:0xd8d3c5
              for(let i=1;i<=floors;i++){
                const ledge=offset(front,0,side*.17)
                box(ledge,glazed?.33:.48,long+.18,rim,4.1+i*3.2,i===floors?.34:.13)
              }
              for(let i=0;i<=4;i++){
                const rib=offset(front,(i/4-.5)*(long-.26),side*.22)
                box(rib,.33,i===0||i===4?.35:.14,rim,4.1+floors*1.6,floors*3.2)
              }
              box(offset(front,0,-side*.51),.12,long,0xf1dcc1,4.06,.055)
              block.shops(p, -side * (deep / 2), long - 0.8, Math.floor(random() * 8))
            }
          }
          if (n % 21 === 9 && mid - q.start > 70 && q.end - mid > 70) {
            const p = at(mid, edge + side * (62 + random() * 26))
            if (vacant(p, q, 13, 46)) block.block(p, 13, 46, 48 + Math.floor(random() * 5) * 6.4, 'apartment')
          }
        }
      }
    }
    // 출발 지점의 뒤쪽도 거울에서 보이는 거리까지 도로와 인도를 연결한다.
    for(const side of [-1,1]){
      const edge=side>0?0:-3.5
      box(at(-70,edge+side*5.25),.14,140,white)
      box(at(-70,edge+side*5.62),.2,140,concrete,.05,.2)
      box(at(-70,edge+side*7.7),4,140,0xa9a49c,.03,.2)
      for(let i=0;i<14;i++){
        const s=-5-i*10
        box(at(s,edge+side*1.75),.12,5,white)
        if(i%2===0)tree(at(s,edge+side*6.92),7.2+i*.12)
        else streetlight(at(s,edge+side*6.1),side)
        if(i%3===1){
          const p=at(s,edge+side*16.4)
          if(vacant(p,track.parts[0],12,25)){
            block.block(p,12,25,16.9+i*.8,i%2?'glass':'brick')
            block.shops(p,-side*6,24,i)
          }
        }
      }
    }
    // 출발선 양편의 작은 녹지. 시험 구간과 겹치는 코스에는 배치하지 않는다.
    for(const side of [-1,1]){
      const edge=side>0?0:-3.5
      const plaza=at(9,edge+side*15)
      if(!vacant(plaza,track.parts[0],10,24))continue
      box(plaza,10,24,0xa9a49c,.03,.2)
      for(const f of [-8,0,8]){
        const planter=offset(plaza,f,-side*3.4)
        box(planter,2.4,6,concrete,.29,.34)
        box(planter,2.1,5.7,0x42372e,.46,.05)
        tree(planter,8+side+f*.12)
        for(const j of [-2,-1,1,2])
          put(flora.far,flora.leaves,offset(planter,j,0),.03,[2.1,1.52,1.9],j===-1?0xe9ab68:0x98b461,false,0,j)
      }
    }
    box(at(-70, -1.75), 14.4, 140, asphalt, -0.06, 0.12)
    box(at(-70, -1.87), 0.12, 140, yellow)
    box(at(-70, -1.63), 0.12, 140, yellow)
    box(at(city.crossing + 8, -1.75), 120, 9, asphalt, -0.065, 0.12)
    for (const s of city.signals) {
      box(at(s + 8, -1.75), 120, 10, asphalt, -0.05, 0.1)
      junction(s)
      wear(at(s - 7, 0), 2.6, 12, 0.13)
    }
    for (const q of track.turns) {
      const p = offset(at(q.start), 7, 0)
      box(p, 42, 14, asphalt, -0.05, 0.1)
      if (q.angle !== -180) label(q.start - 13, 6.4, q.k < 0 ? '↰ 좌회전' : '↱ 우회전')
      else {
        for (let i = 0; i < 6; i++) box(offset(at(q.start), i, -1.75), 0.15, 0.6, yellow, 0.02)
        label(q.start - 13, 6.4, '↶ 유턴')
      }
    }
    box(at(city.crossing, 1.75), 7, 0.3, white, 0.025)
    for (let i = -4.25; i < 5.25; i += 0.9) box(at(city.crossing + 3, i + 0.2), 0.45, 2.4, white, 0.028)
    // 신호 없는 횡단보도 앞의 마름모 예고 표시와 어린이보호구역 노면 글씨
    for (const d of [0, 3.5]) {
      for (const back of [34, 24])
        for (const [f, r, turn] of [[0.9, 0.42, 0.44], [0.9, -0.42, -0.44], [-0.9, 0.42, -0.44], [-0.9, -0.42, 0.44]]) {
          const p = offset(at(city.crossing - back, d), f, r)
          box({ ...p, yaw: p.yaw - turn }, 0.13, 2, white, 0.022)
        }
      label(city.zone[0] + 6, d, '30', true)
      label(city.zone[0] + 10, d, '보호', true)
    }
    label(city.crossing - 12, 6.2, '일시정지')
    for (const s of track.bumps ?? [])
      for (let i = 0; i < 9; i++)
        for (const [f, h] of [[-1.2, 0.02], [-0.6, 0.05], [0, 0.065], [0.6, 0.05], [1.2, 0.02]])
          box(at(s + f, -4.8 + i * 1.2), 1.2, 0.6, i % 2 ? white : yellow, h, 0.03)
    label(city.zone[0] - 12, 6.2, '보호 30')
    label(city.zone[1], 6.2, '최고 50')
    label(20, 6.2, '최고 50')
    if (tunnel) {
      for (const [endS, faceDir] of [[tunnel[0], -1], [tunnel[1], 1]] as const) {
        const portal = at(endS, -1.75)
        put(cube, skin.materials.concrete, portal, 7.0, [21.8, 1.55, 1.6], 0xb8bab5, true)
        put(cube, skin.materials.concrete, portal, 7.9, [19.4, 0.45, 1.9], 0x8f9496, true)
        for (const dSide of [8.55, -12.05]) {
          put(cube, skin.materials.concrete, at(endS, dSide), 3.55, [4.2, 7.1, 1.7], 0xb2b5b0, true)
          put(cube, skin.materials.plain, at(endS + faceDir * 0.88, dSide - Math.sign(dSide + 1.75) * 1.85), 1.3, [0.35, 2.2, 0.08], yellow)
        }
      }
      label(tunnel[0] - 32, 6.2, '터널 전조등')
      panel(at(tunnel[0] - 0.92, -1.75), 6.2, 1.25, 6.95, (ctx) => {
        ctx.fillStyle = '#124634'
        ctx.roundRect(0, 0, 512, 104, 14)
        ctx.fill()
        ctx.strokeStyle = '#e9f2ee'
        ctx.lineWidth = 5
        ctx.strokeRect(6, 6, 500, 92)
        ctx.fillStyle = '#fff'
        ctx.font = `bold 52px ${FONT}`
        ctx.textAlign = 'center'
        ctx.fillText(`한마음터널  ${tunnel[1] - tunnel[0]}m`, 256, 69)
      })
    }
    for (const s of [0, length]) box(at(s, 1.75), 7, 0.5, white, 0.022)
    label(length, 6.2, '종료')
    if (snow)
      for (const [from, to] of track.ice ?? []) {
        const p = at((from + to) / 2, last(from) ? 1.75 : -1.75)
        const sheet = new T.Mesh(new T.PlaneGeometry(last(from) ? 6.6 : 13.6, to - from, 1, 1), iceMat)
        sheet.position.set(p.y, 0.03, -p.x)
        sheet.rotation.set(-Math.PI / 2, 0, -p.yaw)
        sheet.receiveShadow = true
        world.add(sheet)
        label(from - 8, 6.2, '결빙 주의')
      }
    // 길가에 걸쳐 세운 차
    for (const [i, s] of (track.vans ?? []).entries())
      extras.push({ look: 'truck', at: at(s, 6.55), color: [0x3f6c9c, 0xe9ebec, 0x46574b, 0xd8dadb, 0x8a2f2c][i % 5], ground: 0.1 })
    // 우측 갓길·차로 가장자리 도로 공사 구간 (라바콘, 안전 펜스, 점멸 유도등, 작업자)
    if (track.workZone) {
      const [w0, w1] = track.workZone
      label(w0 - 26, 6.2, '도로 공사')
      for (let s = w0; s <= w1; s += 3.5) {
        const taper = s < w0 + 10 ? (s - w0) / 10 : s > w1 - 8 ? (w1 - s) / 8 : 1
        const p = at(s, 5.25 - 0.55 * taper)
        put(cone, skin.materials.plain, p, 0.34, [0.35, 0.68, 0.35], 0xf0591f, true)
        put(cone, skin.materials.plain, p, 0.41, [0.27, 0.16, 0.27], 0xf4f4f2)
        put(cube, skin.materials.plain, p, 0.02, [0.42, 0.04, 0.42], 0xd94a16)
      }
      // 공사 시작 지점의 화살표 유도등 보드와 임시 안전 방호벽
      const board = at(w0 + 2, 5.6)
      pole(offset(board, 0, -0.45), 0.045, 2.1, 0x4a5157)
      pole(offset(board, 0, 0.45), 0.045, 2.1, 0x4a5157)
      put(cube, skin.materials.plain, board, 1.9, [1.5, 0.95, 0.14], 0x161a1e, true)
      for (const [ox, oy] of [[-0.45, 1.9], [-0.15, 2.08], [-0.15, 1.72], [0.15, 1.9], [0.42, 1.9]])
        put(cube, lampOn, offset(board, -0.09, ox), oy, [0.16, 0.14, 0.04], 0xffae1f)
      for (let s = w0 + 10; s < w1 - 8; s += 4.5) {
        put(cube, skin.materials.plain, at(s, 5.85), 0.55, [0.12, 0.9, 3.6], Math.floor(s) % 2 ? yellow : 0x262a2e, true)
      }
      crowd.push(
        { at: { ...at(w0 + 18, 6.6), yaw: at(w0 + 18).yaw - Math.PI / 2 }, tone: 4 },
        { at: { ...at(w0 + 29, 6.7), yaw: at(w0 + 29).yaw - Math.PI / 2 }, tone: 4 },
      )
    }
    // 버스 정류장
    for (const s of city.shelters) {
      const p = at(s, 8.6)
      for (const f of [-2, 2]) pole(offset(p, f, 0.5), 0.05, 2.5, 0x5f676c)
      put(cube, skin.materials.plain, p, 2.52, [1.7, 0.08, 4.6], 0x3d6f8e, true)
      put(cube, skin.materials.plain, offset(p, 0, 0.45), 0.48, [0.4, 0.08, 3], 0x8a6a48, true)
      for (let i = 0; i < 3; i++)
        crowd.push({ at: { ...offset(p, -1.6 + i * 1.5, -0.4 + (i % 2) * 0.3), yaw: p.yaw - Math.PI / 2 }, tone: i + Math.floor(s) })
    }
  } else if (track.yard) {
    for (let s = 40; s < length; s += 2) {
      const q = at(s + 1),
        pitch = Math.atan2(ground(at(s + 2)) - ground(at(s)), 2),
        high = ground(q)
      const strip = (d: number, w: number, color: number, h = 0.012, t = 0.012) =>
        box(offset(q, 0, d), w, 2.02, color, h, t, pitch)
      strip(-1.5, 7, asphalt, -0.06, 0.12)
      strip(-1.5, 0.12, yellow)
      for (const d of [-4.5, 1.5]) strip(d, 0.12, white)
      for (const d of [-4.94, 1.94]) strip(d, 0.14, s % 4 ? 0xf0ae1c : 0xe8e8e4, 0.06, 0.14)
      for (const d of [-5.15, 2.15]) {
        strip(d, 0.06, 0xc3c9cc, 0.62, 0.24)
        if (s % 4 === 0) pole(offset(q, 0, d), 0.05, 0.75, 0x9aa1a5)
        if (high > 0.02)
          put(cube, skin.materials.concrete, offset(q, 0, d), -high / 2 + 0.05, [0.2, high + 0.2, 2.02], 0xa7a9a5, true)
      }
      if (s % 12 === 0) for (const d of [-10, 8]) tree({ ...at(s, d + random() * 3) }, 5 + random() * 2, random() > 0.7)
      if (s % 26 === 0) for (const d of [-34, 32]) thicket(at(s, d + random() * 14), 9 + random() * 6)
    }
    label(477, 2.7, '경사 12%')
  } else {
    for (let s = -14; s < length + 28; s += 0.5) {
      const p = at(s),
        q = at(s + 0.25),
        pitch = Math.atan2(ground(at(s + 0.5)) - ground(p), 0.5),
        high = ground(q)
      const park = Math.abs(s - bay.center) < 7.5
      const strip = (d: number, w: number, color: number, h = 0.012, t = 0.012) =>
        box(offset(q, 0, d), w, 0.55, color, h, t, pitch)
      strip(-1.5, 7, asphalt, -0.06, 0.12)
      // 경사로 옹벽
      if (high > 0.02)
        for (const d of [-5.06, 2.06])
          put(cube, skin.materials.concrete, offset(q, 0, d), -high / 2 + 0.05, [0.18, high + 0.2, 0.52], 0xa7a9a5, true)
      if (!park) {
        strip(-1.5, 0.12, yellow)
        strip(1.5, 0.12, white)
        strip(-4.5, 0.12, white)
        for (const d of [-4.94, 1.94]) strip(d, 0.14, Math.floor(s) % 2 ? 0xf0ae1c : 0xe8e8e4, 0.06, 0.14)
      } else {
        strip(-1.75, 0.12, white)
        if (Math.abs(s + 0.25 - bay.center) > 2.5) strip(1.75, 0.12, white)
      }
      if (s % 14 === 0)
        for (const d of [-9.4, 10.4])
          if (!(d > 0 && s < 30) && Math.abs(s - bay.center) > 9) tree(at(s, d + random() - 0.5), 4.2 + random() * 2, random() > 0.65)
    }
    for (const s of [0, length]) box(at(s), 3, 0.5, white, 0.023)
    label(3.2, 0, '출발', true)
    label(length - 2, 0, '종료', true)
    label(data.slope.start - 11, 2.7, '경사 12%')
    for (const s of stop) box(at(s), 3, 0.15, yellow, 0.028)
    for (const q of track.turns) label(q.start - 6, 2.7, q.k < 0 ? '↰ 좌회전' : '↱ 우회전')
    const corner = at(track.crossTurn.start)
    box(offset(corner, 10, 0), 7, 32, asphalt, -0.066, 0.12)
    box(offset(corner, 12, track.crossTurn.k < 0 ? -10 : 10), 30, 7, asphalt, -0.066, 0.12)
    junction(cross)
    wear(at(cross - 5), 2.4, 9, 0.13)
    box(at(bay.center, 4), 5, 5, asphalt, -0.07, 0.12)
    for (const side of [-1, 1]) {
      box(at(bay.center + side * 1.5, 4.75), 4, 0.12, white)
      for (let i = 0; i <= 30; i++) {
        const theta = (Math.PI * i) / 60
        box(at(bay.center + side * (2.5 - Math.sin(theta)), 2.75 - Math.cos(theta)), 0.13, 0.13, white)
      }
    }
    box(at(bay.center, 6.75), 0.12, 3, white)
    box(at(bay.center, 5.75), 0.16, 3, yellow)
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const p = at(bay.center + side * 2.15, 3.6 + i)
        put(cone, skin.materials.plain, p, 0.33, [0.34, 0.66, 0.34], 0xf0591f, true)
        put(cone, skin.materials.plain, p, 0.4, [0.27, 0.16, 0.27], 0xf4f4f2)
        put(cube, skin.materials.plain, p, 0.02, [0.42, 0.04, 0.42], 0xd94a16)
      }
    label(bay.center - 7, 2.7, '직각주차 →')
    label(data.accel[0] - 10, 2.7, '최저 20')
    label(data.accel[1] - 10, 2.7, '최고 20')
    for (const s of data.accel) box(at(s), 3, 0.16, 0x36c3e7, 0.025)
    label(length, 2.7, '종료')
    grounds()
  }
  function grounds() {
    // 시험장 가장자리의 낮은 생울타리와 수목
    for(let i=0;i<32;i++){
      const p=at(i*.95-4,-6.42+.2*Math.sin(i))
      put(flora.far,flora.leaves,p,-1.12,[3.1,2.15+.14*Math.sin(i*3),2.8],0xbacc8f,false,0,i*.76)
      if(i%9===4)tree(offset(p,0,-.7),7.9+Math.sin(i),false)
    }
    for(let i=0;i<15;i++){
      const p=at(i*.84+3,4.65)
      put(flora.far,flora.leaves,p,-.76,[1.65,1.38,1.9],0xb7c488,false,0,i)
    }
    // 시험장 본관은 출발점에서 정면으로 보인다. 이름은 지어낸 것이다.
    const main: Point = { x: 178, y: 6, yaw: 0 }
    block.block(main, 58, 15, 14.5, 'tile')
    block.block({ x: 176, y: 6, yaw: 0 }, 13, 16, 18, 'glass')
    panel({ x: 167.7, y: 6, yaw: 0 }, 26, 2.3, 19.4, (ctx) => {
      ctx.fillStyle = '#17508f'
      ctx.fillRect(0, 0, 1024, 91)
      ctx.fillStyle = '#fff'
      ctx.font = `bold 66px ${FONT}`
      ctx.textAlign = 'center'
      ctx.fillText('한마음 운전면허시험장 (가상)', 512, 69, 990)
    }, 1024)
    box({ x: 164, y: 6, yaw: 0 }, 64, 13, 0xa9a49c, -0.06, 0.12)
    for (let i = 0; i < 3; i++) {
      const p: Point = { x: 163, y: 24 + i * 2.4, yaw: 0 }
      pole(p, 0.05, 9, 0xd5d9db)
      put(cube, skin.materials.plain, offset(p, 0, 0.85), 8.2, [1.6, 1.05, 0.03], [0xf4f5f5, 0x2b6cb8, 0x2f9155][i], true)
    }
    // 통제실과 전광판
    const tower: Point = { x: 47, y: 15, yaw: 0 }
    for (const f of [-1.3, 1.3]) for (const r of [-1.3, 1.3]) pole(offset(tower, f, r), 0.09, 4, 0x7d868b)
    block.block(tower, 3.6, 3.6, 6.7, 'glass', 4)
    panel({ x: 44.8, y: -12, yaw: -0.18 }, 4.6, 1.75, 4.1, (ctx) => {
      ctx.fillStyle = '#0a0c0e'
      ctx.fillRect(0, 0, 768, 292)
      ctx.strokeStyle = '#555c61'
      ctx.lineWidth = 12
      ctx.strokeRect(6, 6, 756, 280)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#ffb21e'
      ctx.font = `bold 82px ${FONT}`
      ctx.fillText(`${data.name ?? '1코스'}  시험 중`, 384, 122)
      ctx.fillStyle = '#5bea7a'
      ctx.font = `bold 62px ${FONT}`
      ctx.fillText('안전띠를 꼭 매세요', 384, 222)
    }, 768)
    for (const r of [-1.9, 1.9]) pole({ ...offset({ x: 45, y: -12, yaw: -0.18 }, 0, r) }, 0.07, 4.2, 0x6b7378)
    // 응시자 대기 천막
    const tent: Point = { x: 15, y: 9.8, yaw: 0 }
    fleet.contact.fixed(tent,.017,7.9,14,.41)
    for(const side of [-1,1])box(offset(tent,0,side*2.6),.08,11.3,0x194c78,2.49,.24)
    box(tent, 6.6, 12, 0xa9a49c, -0.06, 0.13)
    for (const f of [-5, 0, 5]) for (const r of [-2.4, 2.4]) pole(offset(tent, f, r), 0.045, 2.6, 0xe5e8ea)
    for (const side of [-1, 1]) {
      const obj = new T.Object3D()
      obj.position.set(tent.y + side * 1.3, 2.95, -tent.x)
      obj.rotation.z = -side * 0.3
      obj.scale.set(2.8, 0.05, 11.2)
      obj.updateMatrix()
      chunk(tent).add(cube, skin.materials.plain, obj.matrix, 0xe9edf0, true)
    }
    for (const f of [-3.2, 0, 3.2]) {
      put(cube, skin.materials.plain, offset(tent, f, 0.7), 0.45, [0.45, 0.07, 2.6], 0x2f6ea8, true)
      put(cube, skin.materials.plain, offset(tent, f, 0.95), 0.75, [0.06, 0.45, 2.6], 0x2f6ea8, true)
    }
    for (let i = 0; i < 9; i++) {
      const sit = i < 6
      const p = sit ? offset(tent, -4.1 + i * 1.6, 0.62) : offset(tent, -4.4 + (i - 6) * 3.6, -2.1)
      crowd.push({ at: { ...p, yaw: -Math.PI / 2 + (random() - 0.5) * 0.7 }, tone: i * 3 + 1, sit })
    }
    // 대기 중인 시험차와 옆 코스를 도는 시험차
    for (let i = 0; i < 6; i++) extras.push({ look: 'exam', at: { x: 146, y: 13 + i * 3.1, yaw: Math.PI }, color: 0xf3f4f2 })
    box({ x: 146, y: 21, yaw: 0 }, 22, 9, asphalt, -0.06, 0.12)
    for (let i = 0; i < 7; i++) box({ x: 146, y: 11.4 + i * 3.1, yaw: 0 }, 0.12, 6, white)
    loop = path(
      [[62, 0], [9, 90], [9, 0], [9, 90], [62, 0], [9, 90], [9, 0], [9, 90]],
      { x: 26, y: 27, yaw: 0 },
    )
    for (let s = 0; s < loop.length; s += 1) {
      const p = loop.at(s + 0.5)
      box(p, 6.6, 1.3, asphalt, -0.075, 0.12)
      for (const d of [-3.1, 3.1]) box(offset(p, 0, d), 0.12, 1.08, white, -0.008)
      if (s % 4 < 2) box(p, 0.12, 1.08, yellow, -0.008)
    }
    // 둘레 울타리와 바깥 숲
    for (let i = 0; i < 230; i++) {
      const angle = (i / 230) * Math.PI * 2 + random() * 0.03,
        r = 1 + random() * 0.24
      thicket({ x: 82 + Math.cos(angle) * 176 * r, y: -86 + Math.sin(angle) * 212 * r, yaw: angle }, 9 + random() * 6)
    }
    for (let x = -36; x < 200; x += 3) {
      const p: Point = { x, y: 62, yaw: 0 }
      pole(p, 0.035, 1.9, 0x7f9a86)
      put(cube, skin.materials.plain, offset(p, 1.5, 0), 1.75, [0.04, 0.05, 3], 0x7f9a86)
      put(cube, skin.materials.plain, offset(p, 1.5, 0), 0.4, [0.04, 0.05, 3], 0x7f9a86)
    }
    if (night) for (const [x, y] of [[-6, 6], [30, 6], [66, 6], [84, -30], [120, -58], [150, -100], [150, -150], [150, -200]]) streetlight({ x, y, yaw: 0 }, 1)
  }
  for (const b of chunks.values()) b.build()
  block.build()
  if (lampPositions.length) {
    const positions = new T.BufferGeometry()
    positions.setAttribute('position', new T.Float32BufferAttribute(lampPositions, 3))
    const glow = new T.PointsMaterial({
      map: halo, color: 0xffda96, size: 5.2, transparent: true,
      opacity: night ? .86 : .35, blending: T.AdditiveBlending, depthWrite: false,
    })
    bulbs.push(glow)
    world.add(new T.Points(positions, glow))
  }
  let poolMesh: T.InstancedMesh | null = null
  if (pools.length) {
    poolMesh = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map: halo, color: 0x8a6a3c, blending: T.AdditiveBlending, transparent: true, depthWrite: false }),
      pools.length,
    )
    pools.forEach((m, i) => poolMesh!.setMatrixAt(i, m))
    poolMesh.renderOrder = 2
    world.add(poolMesh)
  }
  const guide = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0x5dfbe6, toneMapped: false }),
    36,
  )
  guide.frustumCulled = false
  // 바퀴 경로는 거울에 비치지 않는다.
  guide.layers.set(1)
  world.add(guide)
  const near: Person[] = []
  return {
    kit: fleet.kit,
    reflection:skin.reflection,
    update(a: Vehicle, c: ControlState, time: number, phase: number, help: boolean, actors: Actor[] = []) {
      const cars = city ? extras.filter((e) => Math.hypot(e.at.x - a.x, e.at.y - a.y) < 220) : [...extras]
      if (loop) {
        const p = loop.at((time * 3.4) % loop.length, 0)
        cars.push({ look: 'exam', at: offset(p, 0, 1.5), color: 0xf3f4f2 })
      }
      const far = (p: { x: number; y: number }) => Math.hypot(p.x - a.x, p.y - a.y)
      for (const m of extraMeshes) m.visible = far({ x: -m.position.z, y: m.position.x }) < m.userData.reach
      for (const g of signals) g.group.visible = far(g.at) < (mobile ? 220 : 330)
      near.length = 0
      for (const p of crowd) if (Math.abs(p.at.x - a.x) + Math.abs(p.at.y - a.y) < 150) near.push(p)
      fleet.draw(actors, time, a, cars, near)
      lights.forEach(({ red, green }, i) => {
        const on = signal(time, phase + i * 7, track.city ? 32 : 40)
        red.color.set(on ? 0xff2a1f : 0x2c0f10)
        green.color.set(on ? 0x0c2a20 : 0x2dffa0)
      })
      guide.visible = help
      if (!help) return
      let i = 0,
        p: Point = a
      for (let j = 0; j < 18; j++) {
        for (const d of [-0.81, 0.81]) {
          const q = offset(p, j === 0 ? a.base : 0, d)
          guide.setMatrixAt(
            i++,
            new T.Matrix4().makeScale(0.1, 0.04, 0.13).setPosition(q.y, ground(q) + 0.05, -q.x),
          )
        }
        const len = c.gear === 'R' || c.selector === 'R' ? -0.4 : 0.4
        p = offset(p, len, 0)
        p.yaw += (len * Math.tan((c.steer * 35 * Math.PI) / 180)) / a.base
      }
      guide.instanceMatrix.needsUpdate = true
    },
    dispose() {
      fleet.dispose()
      block.dispose()
      skin.dispose()
      flora.dispose()
      land.material.dispose()
      for (const b of chunks.values()) b.dispose()
      ;(poolMesh?.material as T.Material | undefined)?.dispose()
      lampOn.dispose()
      iceMat.dispose()
      icePattern?.dispose()
      guide.material.dispose()
      halo.dispose()
      bulbs.forEach((b) => b.dispose())
      extraMeshes.forEach((l) => {
        l.material.map?.dispose()
        l.material.dispose()
      })
    },
  }
}
const cone = new T.ConeGeometry(0.5, 1, 14)
