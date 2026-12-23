import { describe, expect, it } from 'vitest'
import data from '../../public/data/sim/skill_course_01.json'
import city from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import criteria from '../../public/data/road_test.json'
import type { TestItem } from '../../src/lib/types'
import { controls, GRIP, step, stopping, vehicle } from '../../src/sim/core/vehicle'
import { keyboard } from '../../src/sim/input/keyboard'
import { roadTrack, type Config } from '../../src/sim/core/track'
import { driver } from '../../src/sim/session'

const flat = () => 0
function brake(grip: number, v = 14) {
  const a = vehicle('1a'),
    c = { ...controls(), parkingBrake: false, selector: 'N' as const, brake: 1 }
  a.v = v
  while (a.v > 0) step(a, c, flat, grip)
  return a.x
}
describe('실제 운전에서 느끼는 것', () => {
  it('빗길에서는 정지거리가 길어진다', () => {
    // 공기 저항이 있어 v²/2a(12.1m)보다 조금 짧다.
    expect(brake(GRIP.clear)).toBeGreaterThan(11)
    expect(brake(GRIP.clear)).toBeLessThan(12.2)
    expect(brake(GRIP.rain)).toBeGreaterThan(brake(GRIP.clear) * 1.5)
    expect(stopping(14, GRIP.rain)).toBeGreaterThan(stopping(14) + 5)
  })
  it('빗길에서 빠르게 꺾으면 핸들보다 덜 돌고 미끄러진다', () => {
    const turn = (grip: number, v: number) => {
      const a = vehicle('1a'),
        c = { ...controls(), parkingBrake: false, selector: 'N' as const, steer: 0.35 }
      a.v = v
      step(a, c, flat, grip)
      return a
    }
    expect(turn(GRIP.rain, 12).yaw).toBeLessThan(turn(GRIP.clear, 12).yaw)
    expect(turn(GRIP.rain, 12).slip).toBe(true)
    // 시험장 속도에서는 비가 와도 평소처럼 돈다.
    expect(turn(GRIP.rain, 4).yaw).toBe(turn(GRIP.clear, 4).yaw)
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
    expect(go({ ...cfg, weather: 'rain' })).toContain('와이퍼')
    expect(go({ ...cfg, weather: 'clear' })).toBe('')
    expect(go({ ...cfg, mode: 'exam' })).toBe('')
  })
})
