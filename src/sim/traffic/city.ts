import { examCar } from '../core/examCar'
import { condition, PACE } from '../core/condition'
import { stopping } from '../core/vehicle'
import { signal, rng, type Config, type Track } from '../core/track'
export type Look = 'sedan' | 'suv' | 'truck' | 'bus' | 'ambulance' | 'bike' | 'exam'
export type Actor = {
  kind: 'car' | 'person' | 'bus' | 'ambulance'
  s: number
  d: number
  v: number
  // 화면에 그릴 모양과 색 번호. 판정에는 쓰지 않는다.
  look?: Look
  tone?: number
  braking?: boolean
  // 주차된 차 뒤에서 뛰어나온 아이
  dash?: boolean
  // 신호 없는 교차로를 가로지르는 차. +1은 왼쪽에서 오른쪽으로 간다.
  cross?: 1 | -1
}
const LOOKS: Look[] = ['sedan', 'suv', 'bike', 'truck', 'suv', 'sedan', 'truck', 'sedan']
export const situations = [
  '긴급차가 접근합니다. 양보하세요',
  '통학버스 정지 · 일시정지하세요',
  '끼어드는 차량 주의',
  '앞차 급정거 주의',
]
export function traffic(track: Track, cfg: Config, phase: number) {
  const { base, front, rear } = examCar(cfg.license)
  const reach = base + front
  const map = track.city!,
    random = rng(cfg.seed)
  const selected = cfg.section === 6 ? [0] : cfg.section === 7 ? [1] : [0, 1, 2, 3]
  if (selected.length > 2) {
    selected.splice(Math.floor(random() * 4), 1)
    selected.splice(Math.floor(random() * 3), 1)
  }
  const start = track.sections[cfg.section]?.start ?? 0
  const cars: Actor[] = Array.from({ length: 8 }, (_, i) => ({
    kind: 'car',
    s: start + (i % 4) * 65 + 52,
    d: i < 4 ? 3.5 : -3.5,
    v: i < 4 ? 9 : -9,
    look: LOOKS[i],
    tone: i,
  }))
  const actors: Actor[] = []
  const timers = [0, 0, 0, 0]
  // 신호·교차로마다 보행자가 기다린 시간(초), 긴급차 자리
  const late = [...map.signals, 0].map(() => 0)
  let siren = 0
  // 모든 주차 차량 뒤에서 나오지는 않으므로 어디서 나올지는 미리 알 수 없다.
  const chance = rng(cfg.seed ^ 0x5bd1)
  const spots = (cfg.dash ? (track.vans ?? []) : []).map((s) => ({
    s: s + 3.4,
    on: chance() < 0.6,
    out: false,
    d: 7.6,
    v: 0,
  }))
  if (spots.length && !spots.some((q) => q.on)) spots[Math.floor(chance() * spots.length)].on = true
  const pace = cfg.weather ? Math.max(0.65, PACE[cfg.weather]) : 1
  // 신호 없는 교차로: 32초마다 네 대가 가로지르고, 나머지 시간은 비어 있다.
  const crossers: (Actor & { cross: 1 | -1 })[] = []
  const flow = [[1, 1], [5, -1], [12, 1], [16, -1]] as const
  let beat = -1
  const env = {
    actors,
    selected,
    event: -1,
    front: Infinity,
    rear: Infinity,
    closing: 0,
    side: Infinity,
    pedestrian: false,
    sudden: false,
    // 가로지르는 차가 내 앞을 지날 때까지 남은 시간(초)
    cross: Infinity,
    collision: false,
    crossTraffic: false,
    blocked: false,
  }
  function update(s: number, d: number, t: number, playerV: number, blinker = 'off') {
    actors.length = 0
    const dt = 1 / 60
    let runner: Actor | null = null
    for (const spot of spots) {
      if (!spot.on) continue
      const away = spot.s - s
      // 보이고 나서 1초 남짓 안에 끝까지 밟으면 아이 앞에 서고, 그대로 가면 부딪히는 때에 나온다.
      const need = playerV * 0.2 + stopping(playerV, condition(cfg, track, spot.s)) + 2.5
      if (!spot.out && playerV > 1.5 && away > 6 && away < reach + need + playerV * 0.9) spot.out = true
      if (!spot.out) continue
      if (spot.d > 5.3) spot.d = Math.max(5.3, spot.d - 2.6 * dt)
      else {
        // 차 앞을 지날 때까지는 만나는 때에 맞춘 빠르기로, 그 뒤에는 뛰어서 건넌다.
        if (!spot.v) {
          const meet = Math.max(3, away - reach) / Math.max(1.5, playerV) + 0.2
          spot.v = Math.min(3.2, Math.max(0.7, (5.3 - d) / meet))
        }
        spot.d -= (spot.d < d - 1.3 ? 2.6 : spot.v) * dt
      }
      if (spot.d > -11) runner = { kind: 'person', s: spot.s, d: spot.d, v: 0, tone: 4, dash: true }
    }
    env.sudden = !!runner && runner.d < 6 && runner.d > -3
    const centre = map.crossing + 8,
      inside = (at: number, front: number, rear: number) => at + front > map.crossing + 1 && at - rear < map.crossing + 14
    const zebra = (t + phase + map.signals.length * 7) % 32
    if (Math.abs(s - centre) < 140) {
      for (const [at, cross] of flow)
        if (beat >= 0 && beat < at && zebra >= at)
          crossers.push({ kind: 'car', s: centre - cross * 2.2, d: -cross * 48, v: 9, cross, look: cross > 0 ? 'sedan' : 'suv', tone: Math.floor(t) })
      beat = zebra
    } else {
      crossers.length = 0
      beat = -1
    }
    const held = inside(s, reach, rear) || cars.some((c) => inside(c.s, 2.2, 2.2))
    for (const c of crossers) {
      // 교차로 안에 차가 있으면 들어가지 않고 기다린다.
      let gap = held ? ((c.cross > 0 ? -12.5 : 9) - c.d) * c.cross : Infinity
      if (gap < 0) gap = Infinity
      for (const o of crossers) {
        const ahead = (o.d - c.d) * c.cross
        if (o !== c && o.cross === c.cross && ahead > 0) gap = Math.min(gap, ahead - 6)
      }
      const v = Math.min(9, c.v + dt * 2.5, Math.sqrt(8 * Math.max(0, gap)))
      c.braking = v < c.v - 0.005 || v < 0.1
      c.v = v
      c.d += c.cross * v * dt
    }
    while (crossers.length && Math.abs(crossers[0].d) > 50) crossers.shift()
    const busy = crossers.some((c) => c.d * c.cross > -26 && c.d * c.cross < 12)
    for (const car of cars) {
      const dir = car.d < 0 ? -1 : 1
      let gap = Infinity
      for (const other of cars) {
        const dist = (other.s - car.s) * dir
        if (other !== car && other.d === car.d && dist > 0) gap = Math.min(gap, dist - 4.6)
      }
      if (Math.abs(car.d - d) < 1.8 && (s - car.s) * dir > 0) gap = Math.min(gap, (s - car.s) * dir - 4)
      // 옆 차로에서 방향지시등을 켠 차에게는 자리를 내준다.
      const give = dir > 0 && blinker === 'right' && d < 1.8 && s - car.s > -2 && s - car.s < 24
      map.signals.forEach((u, i) => {
        // 맞은편 차의 정지선은 교차로 건너편에 있다.
        const delta = (u - car.s) * dir - (dir < 0 ? 16 : 0)
        if (delta > 2.5 && signal(t, phase + i * 7)) gap = Math.min(gap, delta - 2.5)
      })
      const distance = (map.crossing - car.s) * dir - (dir < 0 ? 16 : 0)
      if (distance > 2.5 && (zebra <= 14 || busy)) gap = Math.min(gap, distance - 2.5)
      if (
        dir > 0 &&
        selected.includes(1) &&
        s > map.events[1] - 85 &&
        timers[1] < 16 &&
        map.events[1] > car.s
      )
        gap = Math.min(gap, map.events[1] - car.s - 7)
      if (runner && (runner.s - car.s) * dir > 0) gap = Math.min(gap, (runner.s - car.s) * dir - 4.5)
      const target = Math.min(
        car.s >= map.zone[0] && car.s <= map.zone[1] ? 7 : 12 * pace,
        Math.sqrt(6 * Math.max(0, gap - 1)),
        give ? Math.max(3, playerV - 3, car.v - 3 * dt) : Infinity,
      )
      const speed = Math.min(target, Math.abs(car.v) + dt * 2.1, Math.max(0, gap / dt))
      car.braking = speed < Math.abs(car.v) - 0.005 || speed < 0.1
      car.v = dir * speed
      car.s += car.v * dt
      if (Math.abs(car.s - s) > 330 || car.s > track.length + 5 || car.s < -5) {
        const next = s - dir * 150
        const spawn = next < 0 || next > track.length ? s + dir * 180 : next
        if (cars.every((o) => o === car || o.d !== car.d || Math.abs(o.s - spawn) > 20)) car.s = spawn
      }
      if (
        car.s >= 0 &&
        car.s <= track.length &&
        Math.abs(car.s - s) < 180 &&
        (dir > 0 || !track.narrow!(car.s))
      )
        actors.push(car)
    }
    for (const [index, u] of [...map.signals, map.crossing].entries()) {
      const time = (t + phase + index * 7) % 32
      if (Math.abs(s - u) > 120 || time < 1 || time > 13) {
        late[index] = 0
        continue
      }
      // 정지선을 넘어 지나가는 차가 있으면 길가에서 기다렸다가 조금 빨리 건넌다.
      if (time < 1.4 + late[index] && late[index] < 4 && s + reach > u && s < u + 5) late[index] += dt
      const walked = (Math.max(0, time - 1 - late[index]) * 13.4) / (12 - late[index])
      for (let j = 0; j < 3; j++)
        actors.push({ kind: 'person', s: u + 2.4 + j * 0.6, d: -6 + walked - j * 0.6, v: 0, tone: j + index * 3 })
    }
    if (runner) actors.push(runner)
    actors.push(...crossers)
    env.event = -1
    for (const i of selected) {
      const u = map.events[i]
      if (s < u - 85 || s > u + (i ? 55 : 110)) continue
      const elapsed = (timers[i] += dt)
      if (elapsed > [26 / pace, 16, 14, 14][i]) continue
      env.event = i
      const halt = Math.min(4 / 3, Math.max(0, elapsed - 4))
      if (i === 0) {
        // 앞이 막혀 있으면 부딪히지 않고 뒤에 붙어 기다린다.
        const at = Math.max(siren, u - 171),
          v = d < 3 && at < s ? Math.min(18 * pace, Math.max(0, s - 9 - at) * 1.5 + playerV) : 18 * pace
        siren = at + v * dt
        actors.push({ kind: 'ambulance', s: siren, d: 0, v })
      }
      if (i === 1) actors.push({ kind: 'bus', s: u, d: 3.5, v: 0 })
      if (i === 2)
        actors.push({ kind: 'car', s: u - 47 + elapsed * 9, d: 3.5 * Math.max(0, 1 - elapsed / 5), v: 9, look: 'suv', tone: 2 })
      if (i === 3)
        actors.push({
          kind: 'car',
          // 4초 뒤 6 m/s²로 멈췄다가 다시 간다.
          s: u - 40 + Math.min(4, elapsed) * 8 + halt * (8 - 3 * halt) + Math.max(0, elapsed - 10) * 10,
          d: 0,
          v: elapsed > 10 ? 10 : 8 - 6 * halt,
          look: 'sedan',
          tone: 6,
          braking: elapsed > 4 && elapsed < 10,
        })
    }
    env.side = env.front = env.rear = env.cross = Infinity
    env.closing = 0
    env.pedestrian = env.crossTraffic = env.blocked = false
    // 길가에 세운 차와도 부딪힌다.
    env.collision = !!track.vans?.some((v) => v - s > -rear - 2.5 && v - s < reach + 2.56 && Math.abs(6.55 - d) < 1.75)
    for (const actor of actors) {
      const delta = actor.s - s,
        lateral = Math.abs(actor.d - d),
        ped = actor.kind === 'person'
      if (actor.cross) {
        const left = (d - actor.d) * actor.cross
        if (left > -3.2 && left < 45) env.cross = Math.min(env.cross, Math.max(0, left - 3.2) / Math.max(4, actor.v))
        if (delta > 0 && lateral < 3.3) env.front = Math.min(env.front, delta - 0.9 - reach)
        if (delta > -rear - 0.9 && delta < reach + 0.9 && lateral < 3.05) env.collision = true
        continue
      }
      const half = ped ? 0.3 : actor.kind === 'bus' ? 3.8 : 2.2
      if (delta > 0 && lateral < 1.85) env.front = Math.min(env.front, delta - half - reach)
      if (delta < 0 && actor.v > 0 && lateral < 3.6 && -delta < env.rear) {
        env.rear = -delta
        env.closing = actor.v - playerV
      }
      // 같은 차로 앞뒤에 붙은 차는 옆 간격으로 보지 않는다.
      if (Math.abs(delta) < 5 && !ped && lateral > 1) env.side = Math.min(env.side, lateral - 1.75)
      if (delta >= -rear - half && delta < reach + half && lateral < (ped ? 1.1 : 1.75)) env.collision = true
      if (ped && !actor.dash && delta > 0 && delta < 10 && Math.abs(actor.d) < 5.25) env.pedestrian = true
      if (actor.v < 0 && delta > 0 && delta < 18) env.crossTraffic = true
      if (!actor.v && !ped && delta > 0 && delta < 18 && lateral < 1.8) env.blocked = true
    }
    return env
  }
  return { update, env, cars }
}
