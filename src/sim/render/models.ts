import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import type { Look } from '../traffic/city'
type Parts = { paint: T.BufferGeometry; rest: T.BufferGeometry; length: number }
export type Model = { geo: T.BufferGeometry; length: number }
const GLASS = 0x141c24,
  RUBBER = 0x14161a,
  TRIM = 0x23272c

function colored(geo: T.BufferGeometry, color: number) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  const c = new T.Color(color),
    n = g.attributes.position.count
  g.setAttribute(
    'color',
    new T.BufferAttribute(
      Float32Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]),
      3,
    ),
  )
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
function wheels(front: number, rear: number, half: number, r = 0.33, wide = 0.2) {
  return [front, rear].flatMap((z) =>
    [-1, 1].flatMap((side) => {
      const tire = new T.CylinderGeometry(r, r, wide, 20)
      const rim = new T.CylinderGeometry(r * 0.62, r * 0.62, wide + 0.012, 12)
      const hub = new T.CylinderGeometry(r * 0.2, r * 0.2, wide + 0.03, 8)
      return [
        [tire, RUBBER],
        [rim, 0x9aa1a8],
        [hub, 0x3a3f45],
      ].map(([g, c]) => {
        const geo = g as T.BufferGeometry
        geo.rotateZ(Math.PI / 2)
        geo.translate(side * half, r, z)
        return colored(geo, c as number)
      })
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
    box(side * half, y, -front, size, 0.13, 0.06, 0xf4f7ff),
    box(side * half, y + 0.05, rear, size, 0.15, 0.06, 0x8f1016),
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
      hull(body, 1.8, 0xffffff, 0.7, 0.08, 0.07),
      hull(roof, 1.42, 0xffffff, 9, 0, 0.03),
      ...pillar(0.35, 0.02),
      ...pillar(suv ? 1.55 : 1.28, suv ? 0.5 : 0.95),
      ...[-1, 1].map((side) => box(side * 0.98, 0.98 + h, -0.72, 0.16, 0.13, 0.1, 0xffffff)),
    ]),
    rest: mergeGeometries([
      hull(glass, 1.6, GLASS, 0.95 + h, 0.3, 0.03),
      box(0, 0.33 + h * 0.3, 0, 1.6, 0.16, 4.3, TRIM),
      box(0, 0.62 + h, -2.32, 0.86, 0.13, 0.05, TRIM),
      box(0, 0.4 + h * 0.6, -2.3, 1.2, 0.14, 0.06, TRIM),
      ...lamps(2.27, 2.29, 0.66, 0.66 + h),
      plate(-2.345, 0.46 + h * 0.7),
      plate(2.325, 0.64 + h),
      ...[-1, 1].flatMap((side) => [
        // 문 이음매와 손잡이
        box(side * 0.905, 0.62 + h, -0.42, 0.012, 0.5, 0.012, TRIM),
        box(side * 0.905, 0.62 + h, 0.5, 0.012, 0.5, 0.012, TRIM),
        box(side * 0.91, 0.8 + h, 0.3, 0.02, 0.03, 0.16, 0x9aa1a8),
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
      ...[-0.43, 2.4].map((z) => box(0, 0.95, z, 1.7, 0.46, 0.05, 0xffffff)),
    ]),
    rest: mergeGeometries([
      hull(windows, 1.71, GLASS, 1.2, 0.08, 0.01),
      colored(wind, GLASS),
      box(0, 0.8, 0.98, 1.66, 0.07, 2.85, 0x5b6067),
      box(0, 0.55, 0.6, 0.7, 0.18, 3.7, TRIM),
      box(0, 0.5, -2.34, 1.6, 0.2, 0.08, TRIM),
      ...lamps(2.36, 2.43, 0.66, 0.76, 0.28),
      ...[-1, 1].flatMap((side) => [
        box(side * 1.0, 1.48, -1.98, 0.14, 0.32, 0.07, TRIM),
        box(side * 0.9, 1.6, -1.95, 0.22, 0.03, 0.03, TRIM),
      ]),
      plate(-2.39, 0.54, true),
      plate(2.44, 0.62, true),
      ...(exam
        ? [box(0, 2.1, -1.2, 0.95, 0.2, 0.28, 0xffd23c), box(0, 0.98, -2.375, 0.8, 0.13, 0.02, 0xffd23c)]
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
    return colored(g, color)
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
    paint: mergeGeometries([box(0, 0.72, -0.2, 0.3, 0.26, 0.55, 0xffffff), box(0, 0.62, -0.62, 0.2, 0.4, 0.12, 0xffffff)]),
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
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.33, metalness: 0.22 })
  // 차마다 다른 색은 도색한 부분(tinted)에만 입힌다.
  skin.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tinted;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb, vColor.rgb, tinted);')
  }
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
