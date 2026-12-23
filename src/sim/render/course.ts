import { trafficView } from './traffic'
import type { Actor } from '../traffic/city'
import * as T from 'three'
import { offset, signal, type Track, type Point } from '../core/track'
import type { Vehicle, ControlState } from '../core/vehicle'

export function course(world: T.Scene, track: Track) {
  const { at, length, stop, cross, data } = track
  const blocks: [T.Matrix4, T.Color][] = []
  const asphalt = 0x525b65,
    white = 0xf7fafc,
    yellow = 0xffbe26
  const ground = (p: Point) => track.height(p.x, p.y)
  function box(p: Point, w: number, l: number, color: number, h = 0.01, t = 0.012, pitch = 0) {
    const obj = new T.Object3D()
    obj.position.set(p.y, ground(p) + h, -p.x)
    obj.rotation.set(pitch, -p.yaw, 0, 'YXZ')
    obj.scale.set(w, t, l)
    obj.updateMatrix()
    blocks.push([obj.matrix, new T.Color(color)])
  }
  const labels: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = []
  function label(s: number, d: number, text: string, flat = false) {
    const p = at(s, d)
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 192
    const ctx = canvas.getContext('2d')!
    if (!flat) {
      ctx.fillStyle = '#14516d'
      ctx.fillRect(0, 0, 512, 192)
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 8
      ctx.strokeRect(8, 8, 496, 176)
      box(p, 0.09, 0.09, 0x8b99a5, 1, 2)
    }
    ctx.fillStyle = 'white'
    ctx.font = 'bold 88px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text, 256, 124, 460)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const mesh = new T.Mesh(
      new T.PlaneGeometry(flat ? 2 : 2.6, flat ? 1.8 : 1),
      new T.MeshBasicMaterial({ map, transparent: true }),
    )
    const place = flat ? p : offset(p, -0.1, 0)
    mesh.position.set(place.y, ground(place) + (flat ? 0.035 : 2.15), -place.x)
    mesh.rotation.set(flat ? -Math.PI / 2 : 0, -p.yaw, 0, 'YXZ')
    world.add(mesh)
    labels.push(mesh)
  }
  const lights: { s: number; red: T.MeshBasicMaterial; green: T.MeshBasicMaterial }[] = []
  function junction(s: number) {
    box(at(s, track.city ? 1.75 : 0), track.city ? 7 : 3, 0.3, white, 0.025)
    for (let i = -4.25; i < (track.city ? 5.25 : 1.5); i += 0.5) box(at(s + 3, i), 0.26, 2, white, 0.028)
    const p = at(s + 6, track.city ? 1.75 : 0)
    box(p, 2, 0.35, 0x101722, 4.2, 0.84)
    box(at(s + 6, track.city ? 6 : 2.3), 0.11, 0.11, 0x394758, 2.2, 4.4)
    box(at(s + 6, track.city ? 4 : 1.4), track.city ? 4.5 : 2, 0.12, 0x394758, 4.2, 0.12)
    function lamp(d: number) {
      const q = offset(p, -0.2, d),
        mat = new T.MeshBasicMaterial()
      const mesh = new T.Mesh(new T.SphereGeometry(0.31, 12, 8), mat)
      mesh.position.set(q.y, 4.2, -q.x)
      world.add(mesh)
      return mat
    }
    lights.push({ s, red: lamp(-0.48), green: lamp(0.48) })
  }
  const bay = data.parking
  box(at(0), 12000, 12000, 0x84aa65, -0.18, 0.12)
  const city = track.city
  const fleet = trafficView(world, track)
  if (city) {
    for (const q of track.parts) {
      const step = q.k ? 0.5 : 5
      for (let s = q.start; s < q.end; s += step) {
        const span = Math.min(q.end - s, step),
          mid = s + span / 2
        const wide = q.k ? span * 2.15 : span + 0.02
        const strip = (d: number, w: number, color: number, h = 0.01, t = 0.016) =>
          box(at(mid, d), w, wide, color, h, t)
        const last = mid >= track.turns.at(-1)!.start - 1120
        strip(
          last ? 1.75 : -1.75,
          last ? 7 : 14.4,
          mid >= city.zone[0] && mid < city.zone[1] ? 0x935854 : asphalt,
          -0.06,
          0.12,
        )
        if (q.angle !== -180) strip(-1.75, 0.15, yellow)
        if (!q.k && Math.floor(s / 5) % 2 === 0) strip(1.75, 0.12, white)
        strip(5.25, 0.14, white)
        if (!last) {
          strip(-8.75, 0.14, white)
          if (!q.k && Math.floor(s / 5) % 2 === 0) strip(-5.25, 0.12, white)
        }
        if (
          !q.k &&
          Math.floor((s - q.start) / 5) % 5 === 0 &&
          !city.signals.some((u) => Math.abs(mid - u - 8) < 16) &&
          Math.abs(city.crossing - mid) > 18 &&
          mid - q.start > 20 &&
          q.end - mid > 20
        ) {
          for (const d of last ? [18] : [-18, 18]) {
            const height = 8 + Math.floor(Math.abs(Math.sin(mid)) * 6) * 4
            box(at(mid, d), 13, 17, mid % 3 < 1 ? 0xc1cdd4 : 0xe1cfb5, height / 2, height)
            for (let floor = 3; floor < height; floor += 4)
              box(at(mid, d - Math.sign(d) * 6.5), 0.15, 14, 0x47687a, floor, 1.7)
          }
        }
      }
    }
    box(at(-70, -1.75), 14.4, 140, asphalt, -0.06, 0.12)
    box(at(-70, -1.75), 0.15, 140, yellow)
    box(at(city.crossing + 8), 48, 9, asphalt, -0.065, 0.12)
    for (const s of city.signals) {
      box(at(s + 8), 42, 10, asphalt, -0.05, 0.1)
      junction(s)
    }
    for (const q of track.turns)
      label(q.start - 26, 6.8, q.angle === -180 ? '↶ 유턴' : q.k < 0 ? '↰ 좌회전' : '↱ 우회전')
    for (let i = -5; i <= 5; i += 0.5) box(at(city.crossing + 3, i), 0.24, 2, white, 0.025)
    box(at(city.crossing, 1.75), 7, 0.3, white, 0.02)
    label(city.crossing - 12, 6.8, '일시정지')
    label(city.zone[0] - 12, 6.8, '보호 30')
    label(city.zone[1], 6.8, '최고 50')
    label(20, 6.8, '최고 50')
    for (const s of [0, length]) box(at(s, 1.75), 7, 0.5, white, 0.022)
    label(length, 6.8, '종료')
  } else {
    for (let s = -14; s < length + 28; s += 0.5) {
      const p = at(s),
        q = at(s + 0.25),
        pitch = Math.atan2(ground(at(s + 0.5)) - ground(p), 0.5)
      const park = Math.abs(s - bay.center) < 7.5
      const strip = (d: number, w: number, color: number, h = 0.012, t = 0.012) =>
        box(offset(q, 0, d), w, 0.55, color, h, t, pitch)
      strip(-1.5, 7, asphalt, -0.06, 0.12)
      if (!park) {
        strip(-1.5, 0.12, yellow)
        strip(1.5, 0.12, white)
        strip(-4.5, 0.12, white)
        for (const d of [-4.94, 1.94]) strip(d, 0.12, 0xd9dce0, 0.06, 0.12)
      } else {
        strip(-1.75, 0.12, white)
        if (Math.abs(s + 0.25 - bay.center) > 2.5) strip(1.75, 0.12, white)
      }
      if (s % 14 === 0)
        for (const d of [-9, 10]) {
          box(at(s, d), 0.4, 0.4, 0x634d38, 1, 2)
          box(at(s, d), 3, 3, 0x367450, 3, 3)
        }
    }
    for (const s of [0, length]) box(at(s), 3, 0.5, white, 0.023)
    label(1, 0, '출 발', true)
    label(length - 1, 0, '종 료', true)
    label(13, 3, '경사 12%')
    for (const s of stop) box(at(s), 3, 0.15, yellow, 0.028)
    for (const q of track.turns) label(q.start - 6, 3, q.k < 0 ? '↰ 좌회전' : '↱ 우회전')
    const corner = at(track.turns[2].start)
    box(offset(corner, 10, 0), 7, 32, asphalt, -0.066, 0.12)
    box(offset(corner, 12, -10), 30, 7, asphalt, -0.066, 0.12)
    junction(cross)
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
    label(bay.center - 7, 3, '직각주차 →')
    label(data.accel[0] - 10, 3, '최저 20')
    label(data.accel[1] - 10, 3, '최고 20')
    for (const s of data.accel) box(at(s), 3, 0.16, 0x36c3e7, 0.025)
    label(length, 3, '종료')
  }
  const material = new T.MeshLambertMaterial()
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, blocks.length)
  blocks.forEach(([m, c], i) => {
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, c)
  })
  world.add(mesh)
  const guide = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ color: 0x5dfbe6 }), 36)
  guide.frustumCulled = false
  world.add(guide)
  return {
    update(a: Vehicle, c: ControlState, time: number, phase: number, help: boolean, actors: Actor[] = []) {
      fleet.draw(actors, time)
      lights.forEach(({ red, green }, i) => {
        const on = signal(time, phase + i * 7, track.city ? 32 : 40)
        red.color.set(on ? 0xff2222 : 0x461b23)
        green.color.set(on ? 0x103c33 : 0x1bff85)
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
      material.dispose()
      guide.material.dispose()
      labels.forEach((l) => {
        l.material.map?.dispose()
        l.material.dispose()
      })
      lights.forEach((l) => {
        l.red.dispose()
        l.green.dispose()
      })
    },
  }
}
