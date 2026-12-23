import { describe, expect, it } from 'vitest'
import data from '../../public/data/sim/skill_course_01.json'
import city from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import criteria from '../../public/data/road_test.json'
import type { TestItem } from '../../src/lib/types'
import { controls, DRY, step, stopping, vehicle } from '../../src/sim/core/vehicle'
import { condition, GRIP } from '../../src/sim/core/condition'
import { keyboard } from '../../src/sim/input/keyboard'
import { roadTrack, type Config } from '../../src/sim/core/track'
import { driver } from '../../src/sim/session'

const WET = { ...DRY, grip: GRIP.rain }
const flat = () => 0
function brake(grip = DRY, v = 14) {
  const a = vehicle('1a'),
    c = { ...controls(), parkingBrake: false, selector: 'N' as const, brake: 1 }
  a.v = v
  while (a.v > 0) step(a, c, flat, grip)
  return a.x
}
describe('실제 운전에서 느끼는 것', () => {
  it('빗길에서는 정지거리가 길어진다', () => {
    // 공기 저항이 있어 v²/2a(12.1m)보다 조금 짧다.
    expect(brake(DRY)).toBeGreaterThan(11)
    expect(brake(DRY)).toBeLessThan(12.2)
    expect(brake(WET)).toBeGreaterThan(brake(DRY) * 1.5)
    expect(stopping(14, WET)).toBeGreaterThan(stopping(14) + 5)
  })
  it('빗길에서 빠르게 꺾으면 핸들보다 덜 돌고 미끄러진다', () => {
    const turn = (grip: typeof DRY, v: number) => {
      const a = vehicle('1a'),
        c = { ...controls(), parkingBrake: false, selector: 'N' as const, steer: 0.35 }
      a.v = v
      step(a, c, flat, grip)
      return a
    }
    expect(turn(WET, 12).yaw).toBeLessThan(turn(DRY, 12).yaw)
    expect(turn(WET, 12).slip).toBe(true)
    // 시험장 속도에서는 비가 와도 평소처럼 돈다.
    expect(turn(WET, 4).yaw).toBe(turn(DRY, 4).yaw)
  })
  it('빠를수록 핸들은 무겁고 더 빨리 돌아온다', () => {
    const turned = (v: number) => {
      const k = keyboard(false)
      k.press('KeyD', vehicle('2a'))
      for (let i = 0; i < 30; i++) k.update(v)
      return k.c.steer
    }
    expect(turned(14)).toBeLessThan(turned(1) * 0.75)
    const back = (v: number) => {
      const k = keyboard(false)
      k.c.steer = 0.8
      for (let i = 0; i < 30; i++) k.update(v)
      return k.c.steer
    }
    expect(back(14)).toBeLessThan(back(2))
  })
  it('연습에서만 날씨와 앞차 간격을 알려 준다', () => {
    const track = roadTrack(data, city, routes[0])
    const cfg: Config = {
      test: 'road',
      mode: 'practice',
      license: '1a',
      seed: 5,
      section: -1,
      route: 0,
      voice: false,
      inspection: 4,
      weather: 'night',
    }
    const go = (cfg: Config) => {
      const run = driver({ track, cfg }, criteria.items as TestItem[]),
        a = vehicle('1a')
      run.reset(a)
      a.v = 6
      run.advance(a, { ...controls(), ignition: 'on', seatbelt: true }, { left: 0, right: 0 })
      return run.flags.advice
    }
    expect(go(cfg)).toContain('전조등')
    expect(go({ ...cfg, weather: 'sunset' })).toContain('전조등')
    expect(go({ ...cfg, weather: 'rain' })).toContain('와이퍼')
    expect(go({ ...cfg, weather: 'clear' })).toBe('')
    expect(go({ ...cfg, mode: 'exam' })).toBe('')
    const inTunnel = driver({ track, cfg: { ...cfg, weather: 'clear' } }, criteria.items as TestItem[]),
      sTunnel = track.city!.tunnel[0] + 10,
      carInTunnel = Object.assign(vehicle('1a'), track.at(sTunnel), { v: 10, rpm: 1200 })
    inTunnel.state.s = sTunnel
    inTunnel.advance(carInTunnel, { ...controls(), ignition: 'on', seatbelt: true }, { left: 0, right: 0 })
    expect(inTunnel.flags.advice).toContain('터널')
  })
})
describe('운전 조건', () => {
  const cfg: Config = {
    test: 'road',
    mode: 'exam',
    license: '1a',
    seed: 5,
    section: -1,
    route: 0,
    voice: false,
    inspection: 4,
  }
  const tracks = routes.map((r) => roadTrack(data, city, r))
  it('눈길·짐·공기압은 정지거리를 늘린다', () => {
    const stop = (extra: Partial<Config>) => brake(condition({ ...cfg, ...extra }, tracks[0]))
    expect(stop({ weather: 'snow' })).toBeGreaterThan(stop({ weather: 'rain' }) * 1.4)
    expect(stop({ load: true })).toBeGreaterThan(stop({}) * 1.2)
    expect(stop({ weather: 'rain', flat: true })).toBeGreaterThan(stop({ weather: 'rain' }))
    const track = tracks[0]
    expect(condition({ ...cfg, weather: 'snow' }, track, track.ice![0][0] + 5).grip).toBe(1.5)
  })
  it('옆바람과 바람 빠진 타이어는 핸들을 놓으면 옆으로 흐른다', () => {
    const drift = (around: typeof DRY) => {
      const a = vehicle('1a'),
        c = { ...controls(), parkingBrake: false, selector: 'N' as const }
      a.v = 14
      for (let i = 0; i < 180; i++) step(a, c, flat, around)
      return a.y
    }
    expect(drift(DRY)).toBe(0)
    expect(drift({ ...DRY, wind: 9 })).toBeGreaterThan(0.3)
    expect(drift({ ...DRY, wind: 9 })).toBeLessThan(2)
    expect(drift({ ...DRY, wind: -9 })).toBeLessThan(-0.3)
    expect(drift({ ...DRY, flat: true })).toBeGreaterThan(0.2)
  })
  it('연료가 떨어지면 시동이 꺼지고 다시 걸리지 않는다', () => {
    const a = vehicle('1a'),
      c = { ...controls(), ignition: 'start' as const }
    a.fuel = 0
    for (let i = 0; i < 5; i++) step(a, c, flat)
    expect(a.rpm).toBe(0)
  })
  it('빙판 안내는 45m 앞부터 빙판이 끝날 때까지 나온다', () => {
    const track = tracks[0],
      [from, to] = track.ice![1],
      run = driver({ track, cfg: { ...cfg, weather: 'snow', mode: 'free' } }, criteria.items as TestItem[]),
      c = { ...controls(), parkingBrake: false, seatbelt: true, ignition: 'on' as const, wiper: true }
    const tip = (s: number) => {
      const a = Object.assign(vehicle('1a'), track.at(s), { v: 5, rpm: 800 })
      run.state.s = s
      run.advance(a, c, { left: 0, right: 0 })
      return run.flags.advice.includes('빙판')
    }
    expect([from - 60, from - 40, from + 2, to - 2, to + 3].map(tip)).toEqual([false, true, true, true, false])
  })
  it('길가 차량과 빙판은 신호·회전과 떨어져 있다', () => {
    for (const track of tracks) {
      expect(track.vans!.length).toBeGreaterThanOrEqual(3)
      expect(track.ice!.length).toBeGreaterThanOrEqual(2)
      for (const s of [...track.vans!, ...track.ice!.flat()]) {
        for (const u of [...track.city!.signals, track.city!.crossing]) expect(Math.abs(s - u)).toBeGreaterThan(35)
        for (const q of track.turns) expect(s < q.start - 35 || s > q.end + 40).toBe(true)
      }
    }
  })
  // 0.9초 뒤에 끝까지 밟는 운전자는 어떤 날씨에서도 아이를 치지 않고, 그 급제동은 감점되지 않는다.
  for (const weather of ['clear', 'rain', 'snow'] as const)
    it('뛰어나온 아이를 보고 멈출 수 있다 · ' + weather, () => {
      let met = 0
      for (let seed = 1; seed < 12; seed++) {
        const track = tracks[seed % 4],
          speed = 13 * (weather === 'snow' ? 0.55 : weather === 'rain' ? 0.8 : 1)
        const run = driver({ track, cfg: { ...cfg, seed, weather, dash: true, mode: 'practice' } }, criteria.items as TestItem[])
        for (const van of track.vans!) {
          const lane = seed % 2 ? 0 : 3.5
          const a = Object.assign(vehicle('1a'), track.at(van - 95, lane), { v: speed, rpm: 1500 }),
            c = { ...controls(), parkingBrake: false, selector: 'N' as const, ignition: 'on' as const, seatbelt: true }
          run.state.s = van - 95
          let seen = 0,
            hit = false
          for (let i = 0; i < 900 && run.state.s < van + 12; i++) {
            const kid = run.flags.actors.find((o) => o.dash)
            if (kid && kid.d < 5.4 && kid.d > -2.5) seen++
            // 앞차는 이 시험과 관계없으므로 아이만 본다.
            c.brake = seen > 54 && kid && kid.d > -2.5 ? 1 : 0
            if (!c.brake) a.v = Math.max(a.v, speed)
            step(a, c, flat, run.around())
            run.advance(a, c, { left: 0, right: 0 })
            run.flags.ended = run.state.done = false
            run.flags.retry = -1
            const now = run.flags.actors.find((o) => o.dash)
            if (now && Math.abs(now.d - lane) < 1.1 && now.s > run.state.s - 1.2 && now.s < run.state.s + 4.14) hit = true
          }
          if (seen) met++
          expect(hit, [weather, seed, van, a.v].join()).toBe(false)
        }
        if (weather === 'clear') expect(run.state.events.some((e) => e.itemId === 'road_21')).toBe(false)
      }
      expect(met).toBeGreaterThan(8)
    })
  it('멈추지 않으면 아이와 부딪힌다', () => {
    const track = tracks[0]
    let crash = 0
    for (let n = 2; n < 12; n++) {
      const seed = n >> 1,
        lane = n % 2 ? 0 : 3.5
      const run = driver({ track, cfg: { ...cfg, seed, dash: true, mode: 'practice' } }, criteria.items as TestItem[])
      for (const van of track.vans!) {
        const a = Object.assign(vehicle('1a'), track.at(van - 60, lane), { v: 9, rpm: 1500 }),
          c = { ...controls(), parkingBrake: false, selector: 'N' as const, ignition: 'on' as const, seatbelt: true }
        run.state.s = van - 60
        for (let i = 0; i < 600 && run.state.s < van + 12; i++) {
          a.v = 9
          step(a, c, flat)
          run.advance(a, c, { left: 0, right: 0 })
          const kid = run.flags.actors.find((o) => o.dash)
          if (run.flags.crash && kid && Math.abs(kid.d - lane) < 1.2) crash++
          run.flags.crash = run.flags.ended = run.state.done = false
          run.flags.retry = -1
        }
      }
    }
    expect(crash).toBeGreaterThan(20)
  })
})
