import { expect, it } from 'vitest'
import type { Config, Track } from '../../src/sim/core/track'
import { controls, vehicle, type ControlState } from '../../src/sim/core/vehicle'
import { roadJudge, roadKinds } from '../../src/sim/judge/road'
import type { Actor, traffic } from '../../src/sim/traffic/city'
import { items, tracks } from './pilot'

// 도로주행 항목마다 "어기면 감점, 지키면 감점 없음"을 한 쌍으로 확인한다.
// 주변 차와 보행자는 진짜 교통 대신 정해 둔 상황(env)을 넣는다.
const quiet = {
  actors: [] as Actor[],
  event: -1,
  front: Infinity,
  rear: Infinity,
  closing: 0,
  side: Infinity,
  pedestrian: false,
  sudden: false,
  cross: Infinity,
  collision: false,
  crossTraffic: false,
  blocked: false,
}
type Env = Partial<typeof quiet>
const track = tracks[0],
  city = track.city!,
  [right, left] = track.turns
const REACH = 3.84 // 뒤차축에서 앞범퍼까지

function scene(at: number, cfg: Partial<Config> = {}) {
  const env = { ...quiet, actors: [] as Actor[] }
  const here = { ...track, sections: [{ label: '시험', start: at, end: Infinity }] } as Track
  const { state, judge } = roadJudge(
    here,
    { test: 'road', mode: 'exam', license: '1a', voice: false, route: 0, section: 0, inspection: 4, seed: 688, ...cfg },
    items,
    (() => ({ env, cars: [], update: () => env })) as unknown as typeof traffic,
  )
  const manual = cfg.license === '1m'
  const a = Object.assign(vehicle(cfg.license ?? '1a'), { rpm: 1500 }),
    c: ControlState = { ...controls(), seatbelt: true, parkingBrake: false, ignition: 'on', blinker: 'left', brake: 0.3 }
  if (manual) c.gear = 2
  else c.selector = 'D'
  const head = { left: -Infinity, right: -Infinity }
  let s = at,
    d = 0
  const x = {
    a,
    c,
    env,
    state,
    get s() {
      return s
    },
    wait(n = 1, set: Partial<ControlState> = {}) {
      Object.assign(c, set)
      for (let i = 0; i < n; i++) {
        Object.assign(a, track.at(s, d))
        judge(a, c, head)
      }
      return x
    },
    /** v(m/s)에 부드럽게 맞추며 to까지 간다. */
    go(to: number, v = 11, set: Partial<ControlState> = {}, side = d) {
      Object.assign(c, { brake: 0 }, set)
      const from = s,
        base = d
      while (s < to) {
        a.v += Math.max(-0.04, Math.min(0.04, v - a.v))
        s = Math.min(to, s + a.v / 60)
        d = base + (side - base) * ((s - from) / (to - from))
        x.wait()
      }
      return x
    },
    /** front가 at에 오도록 부드럽게 선다. */
    stop(front: number) {
      c.brake = 0.25
      while (a.v > 0) {
        const room = front - REACH - s
        a.v = room < 0.02 ? 0 : Math.min(a.v, Math.sqrt(4.4 * room) + 0.05)
        s += a.v / 60
        x.wait()
      }
      return x.wait(15)
    },
    start: () => x.wait(5).go(at + 8, 5).go(at + 20, 11, { blinker: 'off' }),
    look(side: 'left' | 'right') {
      head[side] = state.t
      return x
    },
    /** 규칙대로 차로를 옮긴다. */
    change(to: 0 | 1, bad = '') {
      const dir = to ? 'right' : 'left'
      x.go(s + (bad === '31' ? 5 : 33), 11, { blinker: bad === '30' ? 'off' : dir })
      if (bad !== '29') x.look(dir)
      x.go(s + 14, 11, {}, 1.75 + (to ? 0.02 : -0.02))
      if (bad === '32') c.blinker = 'off'
      x.go(s + 7, 11, {}, to ? 2.7 : 0.8)
      x.go(s + 13, 11, bad === '33' ? {} : { blinker: 'off' }, to * 3.5)
      return x
    },
    around(set: Env) {
      Object.assign(env, set)
      return x
    },
    /** 신호가 원하는 색으로 막 바뀔 때까지 기다린다. */
    light(red: boolean) {
      env.front = 10
      while (state.red === red) x.wait()
      while (state.red !== red) x.wait()
      env.front = Infinity
      return x
    },
    has: (id: string) => state.events.some((e) => e.itemId === 'road_' + id),
    all: () => state.events.map((e) => e.itemId.slice(5)),
  }
  return x
}
type Scene = ReturnType<typeof scene>
const cruise = (cfg?: Partial<Config>) => scene(1600, cfg).start().go(1660)
const parked = (cfg?: Partial<Config>) => cruise(cfg).stop(1690)
const car = (s: number, d: number, v: number, kind: Actor['kind'] = 'car'): Actor => ({ kind, s, d, v })
/** 바르게 우회전한다. */
function turnRight(set: { look?: boolean; lane?: boolean; v?: number; near?: number } = {}) {
  const x = scene(965).start()
  if (set.lane !== false) x.change(1)
  x.go(right.start - 12, 5, { blinker: 'right' })
  if (set.look !== false) x.look('right')
  if (set.near) x.around({ side: set.near })
  return x.go(right.end, set.v ?? 5)
}
const turnLeft = (off = 0, around: Env = {}) =>
  scene(2095)
    .start()
    .go(2130, 8)
    .go(left.start - 12, 5, { blinker: 'left' })
    .around(around)
    .go(left.start - 5, 5, {}, off)
    .go(left.end, 5)
/** 신호등 앞에서 서 있다가 정지선 앞 front까지 간다. */
const lightAt = (red: boolean) => scene(1500).start().stop(1560).light(red)
const finish = (cfg?: Partial<Config>) => scene(track.length - 60, cfg).start().stop(track.length + 6)
const hardBrake = (x: Scene, rate: number) => {
  x.c.brake = 0.8
  for (let i = 0; i < 20; i++) {
    x.a.v -= rate / 60
    x.wait()
  }
  x.c.brake = 0
  return x.wait(10).go(x.s + 20)
}

/** 항목, 상황, 만드는 함수(true면 위반). 네 번째는 상황을 만들려면 함께 생길 수밖에 없는 다른 감점. */
const cases: [string, string, (bad: boolean) => Scene, string[]?][] = [
  ['01', '문을 연 채 출발', (bad) => (((s) => ((s.c.doorClosed = !bad), s.start()))(scene(1600)))],
  ['02', '출발 전 세 방향만 확인', (bad) => scene(1600, { inspection: bad ? 3 : 4 }).start()],
  ['03', '주차브레이크를 채운 채 출발', (bad) => scene(1600).wait(5, { parkingBrake: bad }).start()],
  ['04', '기어를 넣고 10초 정지', (bad) => parked({ license: '1m' }).around({ front: 8 }).wait(620, { clutch: 1, gear: bad ? 1 : 'N' })],
  ['05', '20초 안에 미출발', (bad) => scene(1600).wait(bad ? 1201 : 1140).start()],
  ['06', '시동 꺼지고 10초', (bad) => ((x) => ((x.a.stalled = true), x.around({ front: 8 }).wait(bad ? 600 : 599)))(parked()), ['08']],
  ['07', '까닭 없이 5초 정지', (bad) => parked().around({ front: bad ? Infinity : 20 }).wait(320)],
  ['08', '시동 꺼짐', (bad) => ((x) => ((x.a.stalled = bad), x.wait()))(cruise())],
  ['09', '4,500 RPM', (bad) => ((x) => ((x.a.rpm = bad ? 4500 : 4499), x.wait()))(cruise())],
  ['09', '급하게 출발', (bad) => {
    const x = scene(1600).wait(20)
    for (let i = 0; i < 30; i++) {
      x.a.v += (bad ? 3.3 : 2.7) / 60
      x.wait(1, { brake: 0 })
    }
    return x
  }],
  ['09', '달리면서 핸들을 확 꺾음', (bad) => cruise().wait(1, { steer: bad ? 0.6 : 0.4 })],
  ['10', '출발하며 네 번 울컥거림', (bad) => {
    const x = scene(1600).wait(20)
    x.c.brake = 0
    for (let i = 0; i < 100; i++) {
      x.a.v += bad ? (Math.floor(i / 10) % 2 ? -0.02 : 0.04) : 0.02
      x.wait()
    }
    return x
  }],
  ['11', '출발 신호 없음', (bad) => scene(1600).wait(5, { blinker: bad ? 'off' : 'left' }).go(1605, 5)],
  ['12', '차로에 들어가기 전에 신호 끔', (bad) => scene(1600).wait(5).go(1602, 3).go(1606, 3, { blinker: bad ? 'off' : 'left' })],
  ['13', '들어간 뒤에도 신호 유지', (bad) => scene(1600).wait(5).go(1608, 5).go(1620, 5, { blinker: bad ? 'left' : 'off' })],
  ['14', '시동 걸린 채 다시 시동', (bad) => cruise().wait(1, { ignition: bad ? 'start' : 'on' })],
  ['15', '뻥 뚫린 길에서 시속 29km', (bad) => scene(1600).start().go(1720, bad ? 8.05 : 8.5)],
  ['16', '가속과 제동 반복', (bad) => {
    const x = cruise()
    for (let i = 0; i < 300; i++) {
      x.a.v += bad ? (Math.floor(i / 30) % 2 ? -0.02 : 0.02) : 0
      x.wait()
    }
    return x
  }],
  ['17', '2단으로 고회전 3초', (bad) => ((x) => ((x.a.rpm = 3900), x.wait(181, { gear: bad ? 2 : 3 })))(cruise({ license: '1m' }))],
  ['18', '클러치를 밟고 3초 주행', (bad) => cruise({ license: '1m' }).wait(185, { clutch: bad ? 1 : 0 })],
  ['20', '정지 중 브레이크를 놓음', (bad) => parked().around({ front: 8 }).wait(5, { brake: bad ? 0 : 0.3 })],
  ['21', '까닭 없는 급제동', (bad) => hardBrake(cruise(), bad ? 4.5 : 3.8)],
  ['23', '우회전 전 오른쪽 미확인', (bad) => turnRight({ look: !bad })],
  ['24', '옆 간격 1m 미만', (bad) => cruise().around({ side: bad ? 0.9 : 1.05 }).wait(5)],
  ['25', '안내한 차로 변경을 안 함', (bad) => ((x) => (bad ? x : x.change(1)).go(325))(scene(168).start())],
  ['25', '왼쪽 차로에서 우회전', (bad) => turnRight({ lane: !bad }), ['39']],
  ['26', '오른쪽 차로로 앞지르기', (bad) => (bad ? cruise().change(1) : cruise().go(1727)).around({ rear: 5, closing: -3, side: 1.7 }).wait(5)],
  ['27', '멈춘 줄에 끼어들기', (bad) => cruise().around({ blocked: bad }).change(1)],
  ['28', '차로 밖으로 나감', (bad) => cruise().change(1).go(1760, 11, {}, bad ? 4.6 : 4.3)],
  ['29', '사각 확인 없이 차로 변경', (bad) => cruise().change(1, bad ? '29' : '')],
  ['30', '신호 없이 차로 변경', (bad) => cruise().change(1, bad ? '30' : '')],
  ['31', '20m 앞에서야 신호', (bad) => cruise().change(1, bad ? '31' : '')],
  ['32', '변경이 끝나기 전에 신호 끔', (bad) => cruise().change(1, bad ? '32' : '')],
  ['33', '변경 뒤 10m 넘게 신호 유지', (bad) => cruise().change(1, bad ? '33' : '')],
  ['34', '확인 없이 잇달아 변경', (bad) => {
    const x = cruise().go(1693, 11, { blinker: 'right' }).look('right').go(1705, 3, {}, 1.8)
    return bad ? x.wait(200, { blinker: 'left' }).go(1709, 3, {}, 1.6) : x.go(1712, 5, {}, 3.5)
  }, ['29', '31', '32', '27', '15', '35', '07', '16', '09']],
  ['35', '교차로에서 차로 변경', (bad) => (bad ? scene(1475).start() : scene(1420).start()).change(1)],
  ['36', '빠른 뒤차 앞으로 변경', (bad) => ((x) => x.around({ actors: [car(x.s + 47 - (bad ? 10 : 25), 3.5, 17)] }).change(1))(cruise())],
  ['37', '시속 21km로 우회전', (bad) => turnRight({ v: bad ? 5.9 : 5.4 })],
  ['38', '신호 없는 교차로에서 안 멈춤', (bad) => ((x) => (bad ? x : x.stop(city.crossing - 1)).go(city.crossing + 16, 5))(scene(1262).start().go(1302, 8).go(city.crossing - 30, 5))],
  ['39', '유도선을 벗어나 좌회전', (bad) => turnLeft(bad ? 1.3 : 0.6)],
  ['40', '회전하며 옆 차에 바짝 붙음', (bad) => turnRight({ near: bad ? 0.7 : 1.4 }), ['24']],
  ['41', '막힌 교차로 안에 섬', (bad) => lightAt(false).around({ blocked: bad, front: 5 }).go(bad ? 1568 : 1562, 4).stop(bad ? 1577 : 1569)],
  ['42', '좌회전하며 맞은편 차 앞으로', (bad) => turnLeft(0, { crossTraffic: bad })],
  ['42', '교차 차량 앞으로 진입', (bad) =>
    scene(1262).start().go(1302, 8).go(city.crossing - 30, 5).stop(city.crossing - 1).around({ cross: bad ? 2 : 4 }).go(city.crossing + 16, 5)],
  ['43', '정지선을 넘어서 섬', (bad) => lightAt(false).around({ front: 5 }).go(1564, 3).stop(bad ? 1571.5 : 1569)],
  ['44', '종료 뒤 주차브레이크 안 채움', (bad) => ((x) => ((x.a.rpm = 0), x.wait(310, { parkingBrake: !bad, selector: 'P', ignition: 'off' })))(finish())],
  ['45', '종료 뒤 시동을 안 끔', (bad) => ((x) => ((x.a.rpm = bad ? 800 : 0), x.wait(310, { parkingBrake: true, selector: 'P' })))(finish())],
  ['46', '종료 뒤 P에 안 둠', (bad) => ((x) => ((x.a.rpm = 0), x.wait(310, { parkingBrake: true, selector: bad ? 'N' : 'P', ignition: 'off' })))(finish())],
  ['46', '종료 뒤 1단에 안 둠(수동)', (bad) => ((x) => ((x.a.rpm = 0), x.wait(310, { parkingBrake: true, gear: bad ? 'N' : 1, ignition: 'off' })))(finish({ license: '1m' }))],
  ['dq_ability', '급제동 3회', (bad) => [1, 2, 3].reduce((x, n) => (n < 3 || bad ? hardBrake(x, 4.5) : x), cruise()), ['21']],
  ['dq_signal', '적색에 진입', (bad) => lightAt(bad).go(1580, 4)],
  ['dq_zone', '보호구역 시속 30km 초과', (bad) => scene(3100).start().go(3200, bad ? 8.4 : 8.3)],
  ['dq_center', '중앙선 침범', (bad) => cruise().go(1690, 11, {}, bad ? -1 : -0.9), ['28']],
  ['dq_speed', '시속 60km 초과', (bad) => cruise().go(1790, bad ? 16.72 : 16.6)],
  ['dq_belt', '안전띠를 풂', (bad) => cruise().wait(1, { seatbelt: !bad })],
  ['dq_danger', '충돌', (bad) => cruise().around({ collision: bad }).wait()],
  ['dq_pedestrian', '건너는 사람 앞을 지나감', (bad) => ((x) => x.around({ pedestrian: true, actors: [car(x.s + 4.5, 1, 0, 'person')] }).wait(3))(bad ? cruise() : parked())],
  ['dq_emergency', '긴급차 앞을 막고 달림', (bad) => ((x) => x.around({ event: 0, actors: [car(x.s - 6, 0, 11, 'ambulance')] }).wait(3))(bad ? cruise() : cruise().change(1))],
  ['dq_emergency', '옆 차 때문에 못 비키면 5초까지 봐줌', (bad) =>
    cruise().go(1665, 2).around({ event: 0, actors: [car(1658, 0, 2, 'ambulance'), car(1672, 3.5, 2)] }).wait(bad ? 301 : 299, { blinker: 'right' })],
  ['dq_schoolbus', '선 통학버스를 그냥 지나침', (bad) => ((x) => (bad ? x : x.stop(city.events[1] - 12)).go(city.events[1] + 4, 5))(scene(3690).start().around({ event: 1 }).go(3750, 5))],
]
it.each(cases)('road_%s %s', (id, _what, play, also = []) => {
  const bad = play(true),
    good = play(false)
  expect(bad.has(id), 'bad ' + bad.all().join() + ' @' + bad.s.toFixed(1)).toBe(true)
  expect(good.all().filter((e) => e === id || !also.includes(e)), 'good').toEqual([])
})
it('판정하는 항목은 모두 감점 테스트가 있다', () => {
  const judged = Object.keys(roadKinds).filter((id) => roadKinds[id] !== '제외')
  expect(judged.filter((id) => !cases.some(([k]) => 'road_' + k === id))).toEqual([])
})
