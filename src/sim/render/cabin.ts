import * as T from 'three'
import { painted } from './materials'
import { randomSource } from './landscape'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** 운전석에서 보이는 차 안. 원점은 운전자의 눈, 앞은 -Z, 오른쪽은 +X. */
export function cabin(sedan: boolean, examiner: boolean) {
  const root = new T.Group()
  const mat = (color: number, roughness = 0.85) =>
    new T.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.35 })
  const dark = mat(sedan ? 0x202938 : 0x484440),
    trim = mat(sedan ? 0x414957 : 0x655f55),
    silver = mat(0x9aa2ab, 0.45),
    light = new T.MeshStandardMaterial({ color: 0x747774, roughness: 0.94, envMapIntensity: 0.4 }),
    seat = mat(0x363a40),
    skin = new T.MeshLambertMaterial({ color: 0xd8a884 }),
    vest = new T.MeshLambertMaterial({ color: 0x2f4d74 }),
    cap = new T.MeshLambertMaterial({ color: 0x1e2c40 })
  function add(geo: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const m = new T.Mesh(geo, material)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    root.add(m)
    return m
  }
  /** 두 점을 잇는 기둥 */
  function beam(a: number[], b: number[], w: number, d: number, material: T.Material) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b)
    const m = new T.Mesh(new T.BoxGeometry(w, d, p.distanceTo(q)), material)
    m.position.copy(p).add(q).multiplyScalar(0.5)
    m.lookAt(q)
    root.add(m)
  }
  const L = -0.6,
    R = 1.34
  // 변속기 쪽으로 내려다볼 때 보이는 발판과 격벽
  add(new T.BoxGeometry(2.05,.16,2.08),seat,.38,-1.06,-.1)
  add(new T.BoxGeometry(1.95,.55,.22),dark,.38,-.77,-.685)
  for (const x of [L,R]) add(new T.BoxGeometry(.095,.3,1.35),dark,x,-.91,-.1)
  add(new T.BoxGeometry(.62,.028,.65),seat,.91,-.964,-.23)
  for(let i=0;i<13;i++) add(new T.BoxGeometry(.53,.009,.013),dark,.91,-.95,-.49+i*.04)
  add(new T.BoxGeometry(.59,.19,.016),trim,.91,-.55,-.558)
  add(new T.BoxGeometry(.15,.033,.018),seat,.91,-.49,-.542)
  add(new T.BoxGeometry(.12,.009,.02),silver,.91,-.482,-.535)
  const topZ = sedan ? -.39 : -.695
  const bottomZ = sedan ? -1.09 : -.855
  const roofHeight = sedan ? .307 : .357
  for (const [x, sign] of [[L, -1], [R, 1]]) {
    const upper = x - sign * (sedan ? .134 : .062)
    beam([x, -.5, bottomZ], [upper,.45,topZ], sedan ? .065 : .052,.075,light)
    for(const edge of [-1,1])
      beam([x + edge*.034,-.5,bottomZ], [upper+edge*.034,.45,topZ],.018,.079,dark)
    if (!sedan) {
      const gripX=x-sign*.071
      beam([gripX,-.075,-.726],[gripX-sign*.01,.165,-.687],.023,.029,trim)
      for (const [y,z] of [[-.075,-.726],[.165,-.687]])
        beam([gripX,y,z],[x-sign*.026,y,z-.045],.035,.038,trim)
    }
  }
  add(new T.BoxGeometry(2.04, .14, .12), dark, .39, roofHeight, -.67, .16)
  add(new T.BoxGeometry(2.04, .14, .16), trim, .39, roofHeight+.005, -.645, .16)
  add(new T.BoxGeometry(2, 0.07, 0.16), light, 0.42, 0.47, -0.46)
  add(new T.BoxGeometry(2, 0.05, 1.9), light, 0.42, 0.52, 0.5)
  for (const [x, side] of [[L, -1], [R, 1]] as const) {
    add(new T.BoxGeometry(0.09, 0.5, 1.35), dark, x + side * 0.03, -0.62, -0.1)
    add(new T.BoxGeometry(0.13, 0.045, 1.35), trim, x, -0.36, -0.1)
    // 도어 팔걸이, 창문 스위치 패널, 실내 도어 핸들
    add(new T.BoxGeometry(0.085, 0.055, 0.62), trim, x - side * 0.02, -0.53, -0.05)
    add(new T.BoxGeometry(0.045, 0.015, 0.16), silver, x - side * 0.025, -0.498, -0.22)
    add(new T.BoxGeometry(0.025, 0.035, 0.11), silver, x - side * 0.03, -0.42, -0.34)
    add(new T.BoxGeometry(0.08, 1.1, 0.14), light, x, 0, 0.56)
    add(new T.BoxGeometry(0.05, 0.05, 1.1), light, x + side * 0.01, 0.42, 0.03)
    // 양옆 창 아래의 도어 트림이 대시보드와 만나는 부분
    add(new T.BoxGeometry(.14, .38, .66), dark, x, -.51, -.67)
    add(new T.BoxGeometry(.145, .014, .63), trim, x, -.32, -.67)
  }
  // 선바이저, 룸미러 지지대, 실내등 콘솔
  for (const x of [0.02, 0.84]) {
    add(new T.BoxGeometry(0.46, 0.018, 0.17), light, x, 0.43, -0.53, 0.14)
    add(new T.BoxGeometry(0.04, 0.025, 0.04), silver, x - 0.18, 0.445, -0.47)
  }
  add(new T.BoxGeometry(0.18, 0.026, 0.14), trim, 0.42, 0.45, -0.42)
  add(new T.BoxGeometry(0.03, 0.11, 0.03), dark, 0.42, 0.39, -0.56, -0.25)
  // 대시보드 윗면, 계기판 후드, 센터페시아, 송풍구
  add(new T.BoxGeometry(1.86, 0.1, 0.52), dark, 0.42, -0.4, -0.86, 0.1)
  add(new T.BoxGeometry(1.86, 0.32, 0.11), dark, 0.42, -0.55, -0.62)
  add(new T.BoxGeometry(0.48, 0.045, 0.24), trim, 0.0, -0.33, -0.74, 0.08)
  add(new T.BoxGeometry(0.36, 0.22, 0.06), trim, 0.44, -0.48, -0.64, -0.12)
  add(new T.PlaneGeometry(0.28, 0.14), new T.MeshBasicMaterial({ color: 0x162638 }), 0.44, -0.46, -0.608, -0.12)
  for (const x of [-0.42, 0.24, 0.64, 1.16]) {
    add(new T.BoxGeometry(0.17, 0.055, 0.04), trim, x, -0.43, -0.65, 0.05)
    add(new T.BoxGeometry(0.15, 0.01, 0.045), silver, x, -0.43, -0.646, 0.05)
  }
  // 앞유리 아래의 긴 데크, 제상 송풍구, 알루미늄 장식
  add(new T.BoxGeometry(1.98, .13, .6), dark, .37, -.376, -.83, .055)
  add(new T.BoxGeometry(1.95, .012, .024), silver, .37, -.322, -.568)
  for (const x of sedan ? [-.38,.98] : [-.39, .44, .98]) {
    add(new T.BoxGeometry(.29, .016, .102), trim, x, -.298, -.968, .055)
    for (let j = 0; j < 6; j++)
      add(new T.BoxGeometry(.267, .009, .01), dark, x, -.29 - j*.0008, -1.006 + j*.015, .055)
  }
  // 변속 레버는 운전대와 같은 근거리 장면에서 그린다.
  add(new T.BoxGeometry(sedan ? .26 : .19, .28, .86), dark, .44, sedan ? -.71 : -.87, .04)
  add(new T.BoxGeometry(.032, .036, .22), dark, .36, sedan ? -.56 : -.7, .08, .26)
  if (sedan) {
    // 운전석 쪽 보닛 능선과 아래로 휘는 앞 모서리
    const panel = new T.PlaneGeometry(1.74, 1.15, 64, 16).rotateX(-Math.PI / 2)
    const pos = panel.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const side = Math.abs(pos.getX(i)) / .87
      const depth = .5 - pos.getZ(i) / 1.15
      const ridge = .018 * Math.exp(-(((side - .72 + .13 * depth) / .055) ** 2))
      pos.setY(i, ridge - .036 * side ** 4 - .075 * depth - .026 * depth ** 9)
      pos.setZ(i, pos.getZ(i) + .1 * side ** 4 * depth)
    }
    panel.computeVertexNormals()
    const hood = add(panel, new T.MeshStandardMaterial({
      color: 0xdce4ed, roughness: .31, metalness: .24,
    }), .42, -.387, -1.735)
    hood.receiveShadow = true
  }
  // 조수석
  add(new T.BoxGeometry(0.5, 0.75, 0.14), seat, 0.92, -0.62, 0.62, 0.16)
  add(new T.BoxGeometry(0.26, 0.2, 0.1), seat, 0.92, -0.14, 0.7, 0.16)
  add(new T.BoxGeometry(0.5, 0.14, 0.52), seat, 0.92, -0.98, 0.3)
  if (examiner) {
    const capsule = new T.CapsuleGeometry(0.5, 1, 4, 12)
    const body = (m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0) =>
      add(capsule, m, x, y, z, rx).scale.set(w, h, d)
    body(vest, 0.92, -0.6, 0.42, 0.4, 0.33, 0.26, 0.14)
    body(vest, 0.71, -0.62, 0.24, 0.11, 0.22, 0.11, 1.0)
    body(vest, 1.13, -0.62, 0.24, 0.11, 0.22, 0.11, 1.0)
    body(cap, 0.82, -0.86, 0.12, 0.16, 0.3, 0.17, 1.4)
    body(cap, 1.02, -0.86, 0.12, 0.16, 0.3, 0.17, 1.4)
    add(new T.SphereGeometry(0.115, 18, 14), skin, 0.92, -0.17, 0.42).scale.set(0.9, 1.15, 1)
    add(new T.SphereGeometry(0.02, 10, 8), skin, 0.92, -0.18, 0.312).scale.set(0.8, 1.2, 1)
    for (const side of [-1, 1]) {
      add(new T.SphereGeometry(0.024, 10, 8), skin, 0.92 + side * 0.103, -0.17, 0.43).scale.set(0.5, 1.1, 0.8)
      add(new T.SphereGeometry(0.012, 8, 6), cap, 0.92 + side * 0.04, -0.145, 0.318)
    }
    add(new T.SphereGeometry(0.119, 16, 10, 0, Math.PI, 1.1, 1), dark, 0.92, -0.155, 0.428)
    add(new T.SphereGeometry(0.124, 18, 10, 0, 7, 0, 1.45), cap, 0.92, -0.125, 0.42)
    add(new T.BoxGeometry(0.17, 0.015, 0.12), cap, 0.92, -0.11, 0.29, 0.1)
    // 채점용 태블릿
    add(new T.BoxGeometry(0.26, 0.18, 0.015), dark, 0.92, -0.66, 0.06, -0.8)
    add(new T.PlaneGeometry(0.235, 0.155), new T.MeshBasicMaterial({ color: 0xb8d8ec }), 0.92, -0.655, 0.068, -0.8)
  }
  // 색만 다른 부품은 한 덩어리로 합쳐 한 번에 그린다. 바닥 쪽은 자연스럽게 어둡게 눌러 입체감을 살린다.
  const solid = new Set<T.Material>([dark, trim, silver, light, seat, skin, vest, cap]),
    parts: T.BufferGeometry[] = []
  for (const m of [...root.children] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]) {
    if (!solid.has(m.material)) continue
    m.updateMatrix()
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix),
      { r, g: green, b } = m.material.color,
      pos = g.attributes.position,
      cols = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const ao = T.MathUtils.clamp(0.96 + pos.getY(i) * 0.22, 0.68, 1.05)
      cols[i * 3] = Math.min(1, r * ao)
      cols[i * 3 + 1] = Math.min(1, green * ao)
      cols[i * 3 + 2] = Math.min(1, b * ao)
    }
    g.setAttribute('color', new T.BufferAttribute(cols, 3))
    parts.push(g)
    m.geometry.dispose()
    root.remove(m)
  }
  for (const m of solid) m.dispose()
  // 차광 패널과 문 안감에 잔결을 만들고 측면에서 들어오는 빛을 흩뜨린다.
  const grain = painted(256, 256, (ctx) => {
    const random = randomSource(84)
    const pixels = ctx.createImageData(256, 256)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const shade = 197 + Math.round(random() * 58)
      pixels.data.set([shade, shade, shade, 255], i)
    }
    ctx.putImageData(pixels, 0, 0)
  }, false)
  grain.repeat.set(2.5, 2.5)
  root.add(
    new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: .00075, roughness: 0.81, envMapIntensity: 0.38 }),
    ),
  )
  return {
    root,
    dispose() {
      grain.dispose()
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          ;(o.material as T.Material).dispose()
        }
      })
    },
  }
}
