import type spec from '../../../public/data/sim/skill_course_01.json'
import type { License, TestKind } from '../../lib/types'
export type Layout = typeof spec & { crossTurn?: number }
export type Point = { x: number; y: number; yaw: number }
export type Weather = 'clear' | 'sunset' | 'rain' | 'snow' | 'fog' | 'night'
export type Config = {
  weather?: Weather
  // 옆바람, 짐 가득, 타이어 공기압 부족, 갑자기 나오는 보행자
  wind?: boolean
  load?: boolean
  flat?: boolean
  dash?: boolean
  // 저장한 주행이 어느 노선 지도에서 나온 것인지
  map?: number
  help?: boolean
  test: TestKind
  mode: 'exam' | 'practice' | 'free'
  license: License
  seed: number
  section: number
  route: number
  voice: boolean
  inspection: number
}
/** 노선 모양을 바꾸면 올린다. 예전 지도의 주행은 다시 보기를 막는다. */
export const MAP = 2
export function rng(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export function offset(p: Point, forward: number, right: number) {
  return {
    x: p.x + forward * Math.cos(p.yaw) - right * Math.sin(p.yaw),
    y: p.y + forward * Math.sin(p.yaw) + right * Math.cos(p.yaw),
    yaw: p.yaw,
  }
}
export function path(legs: number[][], origin = { x: 0, y: 0, yaw: 0 }) {
  let p = origin,
    length = 0
  const parts = legs.map(([size, angle]) => {
    const k = Math.sign(angle) / size,
      start = length,
      base = p
    length += angle ? ((Math.abs(angle) * Math.PI) / 180) * size : size
    const at = (s: number, d = 0) => {
      const delta = (s - start) * k
      const center = k
        ? offset(base, Math.sin(delta) / k, (1 - Math.cos(delta)) / k)
        : offset(base, s - start, 0)
      center.yaw += delta
      return offset(center, 0, d)
    }
    p = at(length)
    return { base, k, start, end: length, at, angle }
  })
  const at = (s: number, d = 0) => (parts.find((q) => q.end >= s) ?? parts.at(-1)!).at(s, d)
  function locate(point: { x: number; y: number }, near: number) {
    let best = Infinity,
      s = near,
      d = 0
    for (const q of parts) {
      if (q.end < near - 18 || q.start > near + 18) continue
      const dx = point.x - q.base.x,
        dy = point.y - q.base.y
      const x = dx * Math.cos(q.base.yaw) + dy * Math.sin(q.base.yaw),
        y = dy * Math.cos(q.base.yaw) - dx * Math.sin(q.base.yaw)
      const delta = q.k ? Math.atan2(x * q.k, 1 - y * q.k) / q.k : x
      const u = Math.max(
        q.start === 0 ? -50 : q.start,
        Math.min(q.end === length ? length + 50 : q.end, q.start + delta),
      )
      const pos = q.at(u),
        a = point.x - pos.x,
        b = point.y - pos.y
      const dist = a * a + b * b
      if (dist < best) {
        best = dist
        s = u
        d = b * Math.cos(pos.yaw) - a * Math.sin(pos.yaw)
      }
    }
    return { s, d, error: Math.sqrt(best) }
  }
  return { parts, length, at, locate, turns: parts.filter((q) => q.k) }
}
export function skillTrack(data: Layout) {
  const shape = path(data.legs)
  const h = data.slope
  // 원호의 수평 투영 길이와 접선 높이를 사용한다.
  function ramp(grade: number) {
    const angle = Math.atan(grade),
      x = h.radius * Math.sin(angle),
      z = h.radius * (1 - Math.cos(angle))
    const len = 2 * x + (h.height - 2 * z) / grade
    const arc = (u: number) => h.radius - Math.sqrt(h.radius ** 2 - u ** 2)
    return {
      len,
      x,
      value: (u: number) =>
        u <= 0
          ? 0
          : u < x
            ? arc(u)
            : u < len - x
              ? z + (u - x) * grade
              : u < len
                ? h.height - arc(len - u)
                : h.height,
    }
  }
  const up = ramp(h.up),
    down = ramp(h.down)
  const top = h.start + up.len,
    bottom = top + h.crest + down.len
  const slopeLeg = shape.parts.find((q) => !q.k && q.start <= h.start && q.end >= bottom) ?? shape.parts[0]
  const height = (x: number, y: number) => {
    const dx = x - slopeLeg.base.x,
      dy = y - slopeLeg.base.y,
      cos = Math.cos(slopeLeg.base.yaw),
      sin = Math.sin(slopeLeg.base.yaw)
    if (Math.abs(dy * cos - dx * sin) > 12) return 0
    const u = slopeLeg.start + dx * cos + dy * sin
    return u < top ? up.value(u - h.start) : down.value(bottom - u)
  }
  const crossTurn = shape.turns[data.crossTurn ?? 2] ?? shape.turns.at(-1)!
  const cross = crossTurn.start - 4
  // 차체가 부딪힐 수 있는 표지 기둥, 신호등 기둥, 주차 구역의 고깔
  const bay = data.parking,
    pole = (s: number, name = '표지판', d = 2.7, r = 0.04): Post => ({ s, d, r, name })
  const posts: Post[] = [
    ...[h.start - 11, ...shape.turns.map((q) => q.start - 6), bay.center - 7].map((s) => pole(s)),
    ...[...data.accel.map((s) => s - 10), shape.length].map((s) => pole(s)),
    pole(cross + 6, '신호등 기둥', 2.3, 0.1),
    ...[-1, 1].flatMap((side) => [0, 1, 2, 3].map((i) => pole(bay.center + side * 2.15, '고깔', 3.6 + i, 0.17))),
  ]
  const sections = data.sections.map(([label, start, end]) => ({
    label: String(label),
    start: +start,
    end: +end || shape.length,
  }))
  return {
    ...shape,
    height,
    data,
    cross,
    crossTurn,
    stop: [h.start + 1, top - up.x - 1],
    bottom,
    posts,
    sections,
    limit: (shape.length * 3.6) / 15 + 460,
  }
}
export type Post = { s: number; d: number; r: number; name: string }
export type Track = ReturnType<typeof skillTrack> & {
  city?: City
  route?: Route
  yard?: boolean
  bumps?: number[]
  vans?: number[]
  ice?: number[][]
  workZone?: [number, number]
  // 유턴 앞뒤처럼 진행 방향 쪽 절반만 있는 길
  narrow?: (s: number) => boolean
}
/** 출발 연습장: 평지와 12% 오르막만 있는 곧은 길 */
export function yardTrack(height: (x: number, y: number) => number) {
  return {
    ...path([[900, 0]], { x: -450, y: 0, yaw: 0 }),
    height,
    data: {},
    stop: [],
    sections: [],
    yard: true,
  } as unknown as Track
}
export function signal(t: number, phase: number, period = 32) {
  return (t + phase) % period < 15
}
export function inBay(track: Track, s: number, d: number) {
  const bay = track.data.parking
  const edge = bay.aisle / 2
  if (d <= edge) return d >= -edge
  const r = bay.radius
  const flare = d < edge + r ? r - Math.sqrt(r * r - (edge + r - d) ** 2) : 0
  return Math.abs(s - bay.center) <= bay.width / 2 + flare && d <= edge + bay.length
}

export type Route = (typeof import('../../../public/data/sim/road_routes.json'))[number]
export type City = typeof import('../../../public/data/sim/road_map.json') & Route
export function roadTrack(data: Layout, map: typeof import('../../../public/data/sim/road_map.json'), route: Route): Track {
  const city: City = { ...map, ...route }
  const shape = path(city.legs)
  const turn = shape.parts.findIndex((q) => q.angle === -180),
    back = shape.parts[turn + 1],
    // 유턴 뒤 길과 나란한 만큼만 절반으로 그린다.
    half = [
      Math.max(shape.parts[turn - 1].start + 10, shape.parts[turn].start - (back.end - back.start) - 40),
      back.end - (turn + 2 < shape.parts.length ? 10 : -50),
    ]
  const bumps = [city.zone[0] + 55, city.zone[0] + 185]
  // 신호, 회전, 다른 상황과 떨어진 곧은 길에만 길가 주차 차량과 빙판을 둔다.
  const busy = [
    ...city.signals.map((s) => [s, 75]),
    [city.crossing, 75],
    ...city.events.map((s) => [s, 115]),
    ...city.lanes.map(([from, by]) => [(from + by) / 2, (by - from) / 2 + 45]),
    ...[...city.shelters, ...bumps].map((s) => [s, 25]),
    ...(city.tunnel ? [[(city.tunnel[0] + city.tunnel[1]) / 2, (city.tunnel[1] - city.tunnel[0]) / 2 + 30]] : []),
  ]
  const free = shape.parts
    .filter((q) => !q.k)
    .flatMap((q) =>
      Array.from({ length: Math.floor((q.end - q.start) / 20) }, (_, i) => q.start + 12.5 + i * 20).filter(
        (s) => s > q.start + 45 && s < q.end - 75,
      ),
    )
    .filter((s) => s > 250 && busy.every(([at, room]) => Math.abs(s - at) > room))
  const vans: number[] = [],
    ice: number[][] = []
  for (const s of free) {
    if (vans.length < 5 && s - (vans.at(-1) ?? -999) > 500) vans.push(s)
    else if (ice.length < 5 && vans.every((v) => Math.abs(v - s) > 90) && s - (ice.at(-1)?.[0] ?? -999) > 500)
      ice.push([s, s + 38])
  }
  const narrow = (s: number) => s >= half[0] && s <= half[1]
  // 왼쪽 차로로 달리는 평탄한 직선 구간에 우측 갓길·차로 가장자리 공사 구간(45m)을 1곳 배치한다.
  const workCandidates = shape.parts
    .filter((q) => !q.k)
    .flatMap((q) =>
      Array.from({ length: Math.max(0, Math.floor((q.end - q.start - 90) / 15)) }, (_, i) => q.start + 35 + i * 15),
    )
    .filter(
      (s) =>
        s > 75 &&
        s + 45 < shape.length - 80 &&
        !narrow(s) &&
        !narrow(s + 45) &&
        (city.lanes.findLast(([from]) => from <= s + 45)?.[2] ?? 0) === 0 &&
        city.lanes.every(([from, by]) => s + 55 < from || s - 15 > by) &&
        [...city.signals, city.crossing].every((u) => s + 65 < u || s - 25 > u) &&
        city.events.every((u) => s + 85 < u || s - 55 > u) &&
        (!city.tunnel || s + 60 < city.tunnel[0] || s - 20 > city.tunnel[1]) &&
        vans.every((v) => Math.abs(v - (s + 22)) > 55) &&
        ice.every(([a, b]) => s + 55 < a || s - 15 > b),
    )
  const workZone: [number, number] | undefined =
    workCandidates.length > 0 ? [workCandidates[0], workCandidates[0] + 45] : undefined
  return {
    ...skillTrack(data),
    ...shape,
    vans,
    ice,
    workZone,
    city,
    route,
    // 어린이보호구역 과속방지턱
    bumps,
    height: () => 0,
    narrow,
    sections: city.practice.map(([label, start, end]) => ({
      label: String(label),
      start: +start,
      end: +end,
    })),
  }
}
/** 터널 안으로 얼마나 들어왔는지 0~1 비율로 돌려준다. */
export function tunnelDepth(track: Track, s: number) {
  const t = track.city?.tunnel
  if (!t || s < t[0] - 8 || s > t[1] + 8) return 0
  return Math.max(0, Math.min(1, (s - (t[0] - 8)) / 22, (t[1] + 8 - s) / 22))
}
