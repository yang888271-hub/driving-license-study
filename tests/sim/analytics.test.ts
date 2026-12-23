import { describe, expect, it } from 'vitest'
import course1 from '../../public/data/sim/skill_course_01.json'
import city from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import skillCriteria from '../../public/data/skill_test.json'
import type { TestItem } from '../../src/lib/types'
import { analyzeRun } from '../../src/sim/core/analytics'
import type { Sample } from '../../src/sim/core/run'
import { roadTrack, skillTrack, type Config } from '../../src/sim/core/track'
import { controls, vehicle } from '../../src/sim/core/vehicle'
import { models } from '../../src/sim/render/models'
import { driver } from '../../src/sim/session'
import type { Look } from '../../src/sim/traffic/city'

const skill = skillTrack(course1)
const road = roadTrack(course1, city, routes[0])
const skillItems = skillCriteria.items as TestItem[]

function makeSamples(
  count: number,
  build: (i: number) => { s: number; d?: number; v: number; rpm?: number; steer?: number; stalled?: boolean; slip?: boolean },
): Sample[] {
  return Array.from({ length: count }, (_, i) => {
    const spec = build(i)
    const p = road.at(spec.s, spec.d ?? 0)
    return {
      t: i * 0.1,
      s: spec.s,
      a: Object.assign(vehicle('1m'), p, {
        v: spec.v,
        rpm: spec.rpm ?? 1600,
        stalled: !!spec.stalled,
        slip: !!spec.slip,
      }),
      c: { ...controls(), steer: spec.steer ?? 0, seatbelt: true, ignition: 'on' as const, parkingBrake: false },
    }
  })
}

describe('주행 습관 분석 (analyzeRun)', () => {
  it('안정적인 차로 유지와 부드러운 가감속은 높은 점수와 긍정 피드백을 준다', () => {
    const frames = makeSamples(60, (i) => ({ s: 40 + i * 0.9, d: 0.04, v: 9, rpm: 1800 }))
    const report = analyzeRun(road, frames, [])
    expect(report.laneScore).toBeGreaterThanOrEqual(95)
    expect(report.smoothScore).toBe(100)
    expect(report.engineScore).toBe(100)
    expect(report.maxSpeed).toBeCloseTo(32.4, 1)
    expect(report.feedback.join(' ')).toContain('안정적으로 유지')
    expect(report.feedback.join(' ')).toContain('모범 주행')
  })

  it('차로 편차·급가감속·고회전을 각각 구분해 점수를 낮춘다', () => {
    const drifting = analyzeRun(
      road,
      makeSamples(40, (i) => ({ s: 50 + i, d: 0.85, v: 10 })),
    )
    expect(drifting.laneScore).toBeLessThan(60)
    expect(drifting.avgOffset).toBeGreaterThan(0.8)

    const jerky = analyzeRun(
      road,
      makeSamples(40, (i) => ({ s: 50 + i, d: 0, v: i % 2 ? 12 : 7, steer: i % 2 ? 0.5 : -0.5 })),
    )
    expect(jerky.smoothScore).toBeLessThan(50)
    expect(jerky.feedback.join(' ')).toContain('나눠 밟아')

    const overRev = analyzeRun(
      road,
      makeSamples(40, (i) => ({ s: 50 + i, d: 0, v: 8, rpm: i % 2 ? 4300 : 1800, stalled: i === 10 })),
    )
    expect(overRev.engineScore).toBeLessThan(70)
  })
})

describe('직각주차·경사로 실시간 코칭과 다시 보기 배속', () => {
  const baseCfg: Config = {
    test: 'skill',
    mode: 'practice',
    license: '1m',
    seed: 5,
    section: 4, // 직각주차 구간
    route: 0,
    voice: false,
    inspection: 4,
  }

  it('연습 모드에서는 직각주차·경사로 단계별 코칭을 보여 주고 실전에서는 숨긴다', () => {
    const practice = driver({ track: skill, cfg: baseCfg }, skillItems)
    const a = Object.assign(vehicle('1m'), skill.at(course1.parking.center - 4, 0), { rpm: 900, v: 1.5 })
    const c = { ...controls(), seatbelt: true, ignition: 'on' as const, parkingBrake: false, blinker: 'left' as const }
    practice.advance(a, c, { left: 0, right: 0 })
    expect(practice.flags.coach).toContain('T자 1/4')

    const exam = driver({ track: skill, cfg: { ...baseCfg, mode: 'exam' } }, skillItems)
    exam.advance(a, c, { left: 0, right: 0 })
    expect(exam.flags.coach).toBe('')
  })

  it('다시 보기 배속(0.5×, 2×)에 비례해 재생 시간이 진행된다', () => {
    const frames = makeSamples(100, (i) => ({ s: i, v: 5 }))
    const run = driver(
      { track: road, cfg: { ...baseCfg, test: 'road' } },
      skillItems,
      { frames, phase: 0, seek: 0, close: () => {} },
    )
    const a = vehicle('1m'),
      c = controls()
    run.flags.rate = 2
    for (let i = 0; i < 60; i++) run.advance(a, c, { left: 0, right: 0 })
    expect(run.flags.seek).toBeCloseTo(2, 2)

    run.flags.rate = 0.5
    for (let i = 0; i < 60; i++) run.advance(a, c, { left: 0, right: 0 })
    expect(run.flags.seek).toBeCloseTo(2.5, 2)
  })
})

describe('차량 3D 모델 디테일 무결성', () => {
  const looks: Look[] = ['sedan', 'suv', 'truck', 'exam', 'bus', 'ambulance', 'bike']
  it.each(looks)('%s 모형의 정점·색상·도장 구분 속성이 유효하다', (look) => {
    const kit = models()
    const { geo, length } = kit.get(look)
    expect(length).toBeGreaterThan(1.5)
    const pos = geo.getAttribute('position'),
      col = geo.getAttribute('color'),
      tinted = geo.getAttribute('tinted')
    expect(pos.count).toBeGreaterThan(100)
    expect(col.count).toBe(pos.count)
    expect(tinted.count).toBe(pos.count)
    kit.dispose()
  })
})
