import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import type { Look } from '../traffic/city'
type Parts = { paint: T.BufferGeometry; rest: T.BufferGeometry; length: number }
export type Model = { geo: T.BufferGeometry; length: number }
const GLASS = 0x141c24,
  RUBBER = 0x14161a,
  TRIM = 0x23272c

function colored(geo: T.BufferGeometry, color: number, shade = true) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  const pos = g.attributes.position,
    c = new T.Color(color),
    base = c.toArray(),
    out = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      ao = shade ? Math.min(1.03, 0.76 + Math.max(0, y) * 0.28) : 1
    out[i * 3] = Math.min(1, base[0] * ao)
    out[i * 3 + 1] = Math.min(1, base[1] * ao)
    out[i * 3 + 2] = Math.min(1, base[2] * ao)
  }
  g.setAttribute('color', new T.BufferAttribute(out, 3))
  g.setAttribute('axle', new T.BufferAttribute(new Float32Array(pos.count * 2), 2))
  return g
}
/** 옆모습을 폭만큼 밀어낸다. 앞은 -Z, 오른쪽은 +X. belt 위는 안쪽으로 좁힌다. */
function hull(shape: T.Shape, width: number, color: number, belt = 9, taper = 0, bevel = 0.05) {
  const geo = new T.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.translate(0, 0, bevel - width / 2)
  geo.rotateY(Math.PI / 2)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y > belt) p.setX(i, p.getX(i) * (1 - taper * (y - belt)))
  }
  geo.computeVertexNormals()
  return colored(geo, color)
}
function box(x: number, y: number, z: number, w: number, h: number, l: number, color: number) {
  const g = new T.BoxGeometry(w, h, l)
  g.translate(x, y, z)
  return colored(g, color)
}
function rotating(g: T.BufferGeometry, r: number, z: number) {
  const axis = g.attributes.axle
  for (let i = 0; i < axis.count; i++) axis.setXY(i, r, z)
  return g
}
function wheels(front: number, rear: number, half: number, r = 0.33, wide = 0.2) {
  return [front, rear].flatMap((z) =>
    [-1, 1].flatMap((side) => {
      const tire = new T.CylinderGeometry(r, r, wide, 22)
      const disc = new T.CylinderGeometry(r * 0.66, r * 0.66, wide + 0.008, 16)
      const rim = new T.CylinderGeometry(r * 0.56, r * 0.56, wide + 0.016, 14)
      const hub = new T.CylinderGeometry(r * 0.2, r * 0.2, wide + 0.032, 10)
      const spokes = [0, 1, 2, 3, 4].map((k) => {
        const s = new T.BoxGeometry(wide + 0.024, r * 1.12, r * 0.13)
        s.rotateX((k * Math.PI) / 5)
        s.translate(side * half, r, z)
        return rotating(colored(s, 0xc3c9d0, false), r, z)
      })
      return [
        ...[
          [tire, RUBBER],
          [disc, 0x2c3036],
          [rim, 0xa8b0b8],
          [hub, 0x343940],
        ].map(([g, c]) => {
          const geo = g as T.BufferGeometry
          geo.rotateZ(Math.PI / 2)
          geo.translate(side * half, r, z)
          return rotating(colored(geo, c as number, false), r, z)
        }),
        ...spokes,
      ]
    }),
  )
}
function outline(points: number[][], arches: number[] = [], r = 0.38) {
  const s = new T.Shape()
  s.moveTo(points[0][0], points[0][1])
  for (const x of arches) {
    s.lineTo(x - r, points[0][1])
    s.absarc(x, points[0][1] + 0.02, r, Math.PI, 0, true)
  }
  for (const [x, y] of points.slice(1)) s.lineTo(x, y)
  return s
}
function lamps(front: number, rear: number, half: number, y: number, size = 0.32) {
  return [-1, 1].flatMap((side) => [
    box(side * half, y, -front, size, 0.12, 0.06, 0xf4f7ff),
    box(side * (half + size * 0.42), y, -front + 0.01, size * 0.24, 0.11, 0.055, 0xf2a12e),
    box(side * half, y + 0.05, rear, size, 0.14, 0.06, 0xa8121a),
    box(side * (half - size * 0.28), y + 0.02, rear + 0.005, size * 0.36, 0.05, 0.06, 0xe9eef5),
  ])
}
const plate = (z: number, y: number, truck = false) => box(0, y, z, 0.5, 0.12, 0.03, truck ? 0xe9edf0 : 0xf4f6f8)

function car(suv: boolean): Parts {
  const h = suv ? 0.22 : 0
  const body = outline(
    [
      [-2.2, 0.3 + h * 0.3],
      [2.2, 0.32 + h * 0.3],
      [2.27, 0.55 + h],
      [2.12, 0.74 + h],
      [1.0, 0.92 + h],
      [-1.75, 0.98 + h],
      [-2.2, 0.93 + h],
      [-2.28, 0.6 + h],
    ],
    [-1.38, 1.38],
  )
  const back = suv ? -2.02 : -1.72
  const glass = outline([
    [0.98, 0.9 + h],
    [0.2, 1.38 + h * 1.3],
    [suv ? -1.6 : -0.85, 1.4 + h * 1.3],
    [back, 0.95 + h],
  ])
  const roof = outline([
    [0.3, 1.36 + h * 1.3],
    [0.12, 1.43 + h * 1.3],
    [suv ? -1.6 : -0.75, 1.45 + h * 1.3],
    [suv ? -1.74 : -1.02, 1.37 + h * 1.3],
  ])
  // 양 모서리를 안으로 모아 보닛과 범퍼가 차체 옆면까지 둥글게 이어지도록 한다.
  const shell = hull(body, 1.8, 0xffffff, 0.7, 0.08, 0.1)
  const vertices = shell.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i)
    vertices.setZ(i, z - Math.sign(z) * Math.max(0, Math.abs(z) - 1.92) * 0.27 * x * x)
    vertices.setX(i, x * (1 - 0.15 * Math.max(0, Math.abs(z) - 1.8)))
  }
  shell.computeVertexNormals()
  const pillar = (z: number, lean: number) =>
    [-1, 1].map((side) => {
      const g = new T.BoxGeometry(0.05, 0.5 + h * 0.3, 0.1)
      g.rotateX(lean)
      g.rotateZ(side * 0.17)
      g.translate(side * 0.745, 1.15 + h * 1.1, z)
      return colored(g, 0xffffff)
    })
  return {
    length: 4.62,
    paint: mergeGeometries([
      shell,
      hull(roof, 1.42, 0xffffff, 9, 0, 0.03),
      ...pillar(0.35, 0.02),
      ...[-1, 1].map((side) => {
        const g = new T.BoxGeometry(0.062, 0.91, 0.071)
        g.rotateX(1.02 - h * 0.25)
        g.rotateZ(side * 0.22)
        g.translate(side * 0.737, 1.16 + h * 1.16, -0.6)
        return colored(g, 0xffffff)
      }),
      ...pillar(suv ? 1.55 : 1.28, suv ? 0.5 : 0.95),
      ...[-1, 1].map((side) => box(side * 0.98, 0.98 + h, -0.72, 0.16, 0.13, 0.1, 0xffffff)),
    ]),
    rest: mergeGeometries([
      hull(glass, 1.6, GLASS, 0.95 + h, 0.3, 0.03),
      box(0, 0.33 + h * 0.3, 0, 1.64, 0.16, 4.32, TRIM),
      box(0, 0.62 + h, -2.32, 0.94, 0.16, 0.05, TRIM),
      box(0, 0.68 + h, -2.33, 0.98, 0.028, 0.055, 0xc7ced6),
      box(0, 0.38 + h * 0.6, -2.3, 1.28, 0.13, 0.06, TRIM),
      box(0, 0.36 + h * 0.5, 2.28, 1.38, 0.12, 0.07, TRIM),
      box(0.46, 0.31 + h * 0.4, 2.31, 0.12, 0.06, 0.08, 0xadb5bd),
      box(0, 1.44 + h * 1.3, suv ? 1.15 : 0.68, 0.04, 0.09, 0.16, TRIM),
      box(0, 0.651 + h, -2.356, 0.89, 0.24, 0.035, 0x101419),
      box(0, 0.683 + h, -2.384, 0.112, 0.065, 0.022, 0x9faeb9),
      box(0, 0.68 + h, -2.4, 0.078, 0.032, 0.012, TRIM),
      box(0, 0.753 + h, 2.338, 1.52, 0.055, 0.026, 0x72151e),
      box(0, 0.804 + h, 2.34, 1.32, 0.018, 0.022, 0xcbd4da),
      box(0, 1.345 + 1.3 * h, suv ? 1.71 : 1.01, 0.38, 0.03, 0.055, 0xa82021),
      ...[-1, 1].flatMap((side) => [
        box(side * 0.64, 0.74 + h, 2.334, 0.35, 0.137, 0.058, 0x94111b),
        box(side * 0.64, 0.777 + h, 2.368, 0.335, 0.032, 0.014, 0xff4437),
        box(side * 0.61, 0.716 + h, 2.37, 0.15, 0.026, 0.014, 0xe6e6d9),
        box(side * 0.595, 0.692 + h, -2.363, 0.105, 0.073, 0.022, 0xc1d4e0),
        box(side * 0.747, 0.692 + h, -2.363, 0.103, 0.073, 0.022, 0x93abbe),
        box(side * 0.794, 0.661 + h, -2.368, 0.029, 0.087, 0.019, 0xffe8ba),
        box(side * 0.63, 0.437 + h * 0.6, -2.322, 0.284, 0.118, 0.041, TRIM),
        box(side * 0.62, 0.354 + h * 0.5, 2.296, 0.204, 0.034, 0.035, 0xc42a22),
        ...(suv ? [box(side * 0.59, 1.792, 0, 0.05, 0.056, 2.1, 0x535962)] : []),
      ]),
      ...Array.from({ length: 4 }, (_, i) => box(0, 0.56 + h + i * 0.032, -2.377, 0.9, 0.011, 0.014, 0x606970)),
      ...[-1, 1].flatMap((side) => [
        box(side * 0.648, 0.692 + h, -2.313, 0.38, 0.156, 0.046, 0x141c25),
        box(side * 0.675, 0.743 + h, -2.388, 0.326, 0.022, 0.012, 0xe3f8ff),
        box(side * 0.56, 0.67 + h, -2.388, 0.075, 0.063, 0.012, 0x6c7b85),
        box(side * 0.72, 0.42 + h * 0.6, -2.319, 0.144, 0.055, 0.032, 0x485363),
        box(side * 0.625, 0.354 + h * 0.5, -2.341, 0.24, 0.022, 0.028, 0x9ea9b4),
      ]),
      plate(-2.39, 0.46 + h * 0.7),
      plate(2.375, 0.64 + h),
      ...[-1, 1].flatMap((side) => [
        // 문 이음매, 크롬 몰딩, 손잡이
        box(side * 0.905, 0.62 + h, -0.42, 0.012, 0.5, 0.012, TRIM),
        box(side * 0.905, 0.62 + h, 0.5, 0.012, 0.5, 0.012, TRIM),
        box(side * 0.898, 0.92 + h, 0.08, 0.016, 0.022, 1.72, 0xbec5cd),
        box(side * 0.91, 0.8 + h, 0.3, 0.02, 0.03, 0.16, 0xadb5bd),
        box(side * 0.91, 0.8 + h, -0.58, 0.02, 0.03, 0.16, 0xadb5bd),
      ]),
      ...wheels(-1.38, 1.38, 0.8),
    ]),
  }
}
/** 1종 보통 시험에 쓰는 형태의 1톤 트럭. 앞에 엔진룸이 거의 없다. */
function truck(exam: boolean): Parts {
  const cab = outline(
    [
      [0.55, 0.42],
      [2.28, 0.42],
      [2.36, 0.8],
      [2.26, 1.18],
      [1.86, 1.95],
      [0.62, 2.0],
      [0.52, 1.9],
    ],
    [],
  )
  const windows = outline([
    [0.78, 1.2],
    [2.1, 1.2],
    [1.78, 1.82],
    [0.78, 1.84],
  ])
  const wind = new T.BoxGeometry(1.46, 0.74, 0.03)
  wind.rotateX(-0.5)
  wind.translate(0, 1.54, -2.085)
  return {
    length: 4.8,
    paint: mergeGeometries([
      hull(cab, 1.7, 0xffffff, 1.2, 0.08, 0.05),
      ...[-1, 1].map((side) => box(side * 0.83, 0.95, 0.98, 0.05, 0.46, 2.85, 0xffffff)),
      ...[-1, 1].flatMap((side) =>
        [-0.05, 0.62, 1.3, 1.98].map((z) => box(side * 0.86, 0.95, z, 0.03, 0.42, 0.07, 0xffffff)),
      ),
      ...[-0.43, 2.4].map((z) => box(0, 0.95, z, 1.7, 0.46, 0.05, 0xffffff)),
    ]),
    rest: mergeGeometries([
      hull(windows, 1.71, GLASS, 1.2, 0.08, 0.01),
      colored(wind, GLASS, false),
      box(0, 0.8, 0.98, 1.66, 0.07, 2.85, 0x545961),
      box(0, 0.55, 0.6, 0.72, 0.18, 3.74, TRIM),
      box(0, 0.5, -2.35, 1.66, 0.22, 0.09, TRIM),
      box(0, 0.78, -2.365, 0.96, 0.16, 0.04, TRIM),
      box(0, 0.84, -2.37, 0.92, 0.025, 0.045, 0xc3cad2),
      ...[-0.32, 0.22].map((x) => box(x, 1.19, -2.26, 0.44, 0.022, 0.03, TRIM)),
      ...lamps(2.36, 2.43, 0.66, 0.76, 0.28),
      ...[-1, 1].flatMap((side) => [
        box(side * 1.0, 1.48, -1.98, 0.14, 0.32, 0.07, TRIM),
        box(side * 0.9, 1.6, -1.95, 0.22, 0.03, 0.03, TRIM),
        box(side * 0.86, 1.04, -1.18, 0.02, 0.035, 0.15, TRIM),
        box(side * 0.86, 0.88, -1.92, 0.02, 0.05, 0.1, 0xf09c2b),
        box(side * 0.74, 0.34, 1.66, 0.22, 0.24, 0.03, RUBBER),
      ]),
      plate(-2.39, 0.54, true),
      plate(2.44, 0.62, true),
      ...(exam
        ? [
            box(0, 2.02, -1.2, 1.06, 0.04, 0.34, TRIM),
            box(0, 2.13, -1.2, 0.96, 0.21, 0.28, 0xffd23c),
            box(0, 0.98, -2.378, 0.82, 0.13, 0.02, 0xffd23c),
          ]
        : []),
      ...wheels(-1.42, 1.3, 0.74, 0.32, 0.2),
    ]),
  }
}
function van(bus: boolean): Parts {
  const half = bus ? 3.8 : 2.45,
    top = bus ? 2.75 : 2.25
  const body = outline(
    [
      [-half, 0.38],
      [half, 0.38],
      [half + 0.05, 0.95],
      [half - (bus ? 0.15 : 0.75), bus ? 1.6 : 1.25],
      [half - (bus ? 0.32 : 1.25), top - 0.1],
      [half - (bus ? 0.5 : 1.45), top],
      [-half + 0.08, top],
      [-half, top - 0.1],
    ],
    [-half * 0.62, half * 0.62],
    0.42,
  )
  const wide = bus ? 2.1 : 1.85
  const strips = bus
    ? [
        box(0, 1.92, 0.15, wide + 0.02, 0.72, half * 2 - 1.3, GLASS),
        box(0, 2.0, -half + 0.12, wide - 0.35, 0.85, 0.3, GLASS),
        box(0, 1.25, 0, wide + 0.015, 0.12, half * 2 - 0.4, 0x23272c),
      ]
    : [
        box(0, 1.58, -0.95, wide - 0.06, 0.48, 0.95, GLASS),
        box(0, 1.2, 0.4, wide + 0.015, 0.16, half * 2 - 1.6, 0xd8262c),
        box(0, 0.95, 0.4, wide + 0.015, 0.05, half * 2 - 1.6, 0x1f9a55),
      ]
  if (!bus) {
    const glass = new T.BoxGeometry(wide - 0.32, 0.95, 0.03)
    glass.rotateX(-0.47)
    glass.translate(0, 1.7, -half + 0.93)
    strips.push(colored(glass, GLASS))
  }
  return {
    length: half * 2,
    paint: hull(body, wide, 0xffffff, 1.5, 0.05, 0.06),
    rest: mergeGeometries([
      ...strips,
      box(0, bus ? 1.92 : 1.64, half + 0.066, wide - 0.26, bus ? 0.74 : 0.54, 0.04, GLASS),
      box(0, 1.13, half + 0.072, wide - 0.16, 0.062, 0.033, TRIM),
      ...[-1, 1].flatMap((side) => [
        box(side * (wide / 2 + 0.104), 1.69, -half + 0.47, 0.17, 0.32, 0.1, TRIM),
        box((side * wide) / 2, 1.61, -half + 0.49, 0.24, 0.035, 0.038, TRIM),
        ...Array.from({ length: bus ? 6 : 2 }, (_, i) =>
          box(
            side * (wide / 2 + 0.02),
            bus ? 1.92 : 1.57,
            i - (bus ? 2.5 : 1.4),
            0.036,
            bus ? 0.74 : 0.49,
            0.064,
            TRIM,
          ),
        ),
      ]),
      ...lamps(half + 0.03, half + 0.02, wide / 2 - 0.25, 0.8),
      box(0, 0.42, 0, wide - 0.2, 0.14, half * 2 - 0.1, TRIM),
      plate(-half - 0.07, 0.55),
      plate(half + 0.04, 0.75),
      ...wheels(-half * 0.62, half * 0.62, wide / 2 - 0.1, 0.38, 0.22),
    ]),
  }
}
function bike(): Parts {
  const cyl = (r: number, w: number, z: number, color: number) => {
    const g = new T.CylinderGeometry(r, r, w, 18)
    g.rotateZ(Math.PI / 2)
    g.translate(0, 0.3, z)
    return rotating(colored(g, color), 0.3, z)
  }
  const limb = (x: number, y: number, z: number, len: number, r: number, lean: number, color: number) => {
    const g = new T.CapsuleGeometry(r, len, 3, 8)
    g.rotateX(lean)
    g.translate(x, y, z)
    return colored(g, color)
  }
  const helmet = new T.SphereGeometry(0.16, 14, 10)
  helmet.translate(0, 1.6, -0.12)
  return {
    length: 2,
    paint: mergeGeometries([
      box(0, 0.72, -0.2, 0.3, 0.26, 0.55, 0xffffff),
      box(0, 0.62, -0.62, 0.2, 0.4, 0.12, 0xffffff),
    ]),
    rest: mergeGeometries([
      cyl(0.3, 0.13, -0.68, RUBBER),
      cyl(0.3, 0.15, 0.66, RUBBER),
      box(0, 0.5, 0.05, 0.24, 0.3, 0.8, TRIM),
      box(0, 0.78, 0.3, 0.28, 0.12, 0.7, 0x1c1c1f),
      box(0, 1.02, 0.62, 0.42, 0.4, 0.42, 0xc8452f),
      box(0, 0.98, -0.6, 0.62, 0.04, 0.05, TRIM),
      box(0, 0.8, -0.72, 0.16, 0.14, 0.06, 0xf4f7ff),
      box(0, 0.68, 1.0, 0.16, 0.1, 0.04, 0x8f1016),
      limb(0, 1.18, 0.12, 0.38, 0.17, -0.25, 0x2c3e57),
      colored(helmet, 0xe9ecef),
      ...[-1, 1].flatMap((s) => [
        limb(s * 0.17, 0.78, -0.05, 0.36, 0.075, 1.25, 0x20242b),
        limb(s * 0.18, 0.48, -0.26, 0.32, 0.06, 0.2, 0x20242b),
        limb(s * 0.24, 1.18, -0.24, 0.4, 0.05, 1.05, 0x2c3e57),
      ]),
    ]),
  }
}
const makers: Record<Look, () => Parts> = {
  sedan: () => car(false),
  suv: () => car(true),
  truck: () => truck(false),
  exam: () => truck(true),
  bus: () => van(true),
  ambulance: () => van(false),
  bike,
}
export function models() {
  const cache = new Map<Look, Model>()
  const skin = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.22,
    envMapIntensity: 1.08,
  })
  // 차마다 다른 색과 광택은 도색한 부분(tinted)에만 입히고, 타이어·유리 몰딩은 반무광으로 둔다.
  skin.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tinted;\nvarying float vTinted;')
      .replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvTinted = tinted;\nvColor.rgb = mix(color.rgb, vColor.rgb, tinted);',
      )
    // 이동 거리를 반지름으로 나눠 바퀴만 회전시킨다. 정차·재생 시에도 시간에 의존하지 않는다.
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        #ifdef USE_INSTANCING
          attribute vec2 axle;
          attribute float travel;
        #endif`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        #ifdef USE_INSTANCING
          mat2 spin=mat2(1.);
          if(axle.x>0.){
            float phase=-travel/axle.x;
            spin=mat2(cos(phase),sin(phase),-sin(phase),cos(phase));
            objectNormal.yz=spin*objectNormal.yz;
          }
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          if(axle.x>0.)transformed.yz=axle+spin*(transformed.yz-axle);
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTinted;')
      .replace(
        '#include <opaque_fragment>',
        `
        float glass=(1.-vTinted)*smoothstep(.006,.011,vColor.b-vColor.r)*(1.-smoothstep(.026,.06,vColor.b));
        float fresnel=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
        vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float skyline=floor(atan(reflected.x,reflected.z)*16.);
        float roof=.18+.33*fract(sin(skyline*27.1)*437.38);
        float sky=smoothstep(roof-.035,roof+.035,reflected.y);
        vec3 sheen=vec3(.51,.71,.94)*(.014+.052*sky+.12*fresnel);
        outgoingLight=mix(outgoingLight, min(outgoingLight*.33,vec3(.082)) + sheen,glass);
        outgoingLight+=vTinted*(.01+.12*fresnel)*sky*vec3(.71,.82,1.);
        #include <opaque_fragment>`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.6, 0.2, vTinted);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.08, 0.28, vTinted);',
      )
  }
  skin.customProgramCacheKey = () => 'vehicle-skin-v2'
  function build(look: Look): Model {
    const { paint, rest, length } = makers[look]()
    const parts = [paint, rest].map((g, i) =>
      g.setAttribute('tinted', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1 - i), 1)),
    )
    return { geo: mergeGeometries(parts), length }
  }
  return {
    skin,
    get(look: Look) {
      if (!cache.has(look)) cache.set(look, build(look))
      return cache.get(look)!
    },
    dispose() {
      for (const m of cache.values()) m.geo.dispose()
      skin.dispose()
    },
  }
}
export type Models = ReturnType<typeof models>
