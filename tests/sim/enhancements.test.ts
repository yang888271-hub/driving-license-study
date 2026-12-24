import { describe, expect, it } from 'vitest'
import bankData from '../../public/data/questions.json'
import skillCriteria from '../../public/data/skill_test.json'
import roadCriteria from '../../public/data/road_test.json'
import course1 from '../../public/data/sim/skill_course_01.json'
import city from '../../public/data/sim/road_map.json'
import routes from '../../public/data/sim/road_routes.json'
import type { Question, TestItem } from '../../src/lib/types'
import { relatedTheoryQuestions } from '../../src/lib/linkTheory'
import { acousticProfile } from '../../src/sim/audio/sound'
import { roadTrack, type Config } from '../../src/sim/core/track'
import { controls, vehicle } from '../../src/sim/core/vehicle'
import { driver } from '../../src/sim/session'

const bank = bankData.questions as Question[]
const roadItems = roadCriteria.items as TestItem[]
const allItemById = new Map<string, TestItem>([
  ...(skillCriteria.items as TestItem[]).map((i) => [i.id, i] as const),
  ...roadItems.map((i) => [i.id, i] as const),
])
const roadTracks = routes.map((r) => roadTrack(course1, city, r))

describe('차종별 엔진음 및 터널 음향 프로파일', () => {
  it('1톤 화물차(디젤)와 2종 승용차(가솔린)의 엔진 주파수와 톤을 구분한다', () => {
    const truck = acousticProfile(2000, 10, 0.4, false, 0)
    const sedan = acousticProfile(2000, 10, 0.4, true, 0)
    expect(truck.lowFreq).toBeLessThan(sedan.lowFreq)
    expect(truck.lowGain).toBeGreaterThan(sedan.lowGain)
    expect(truck.lowCutoff).toBeLessThan(sedan.lowCutoff)
    expect(acousticProfile(0, 0, 0, false, 0).lowGain).toBe(0)
  })

  it('터널 진입 깊이가 깊어질수록 잔향(echoGain)과 노면 공명이 증가한다', () => {
    const outside = acousticProfile(2200, 13, 0.3, true, 0)
    const inside = acousticProfile(2200, 13, 0.3, true, 1)
    expect(outside.echoGain).toBe(0)
    expect(inside.echoGain).toBeGreaterThan(0.35)
    expect(inside.roadGain).toBeGreaterThan(outside.roadGain * 1.4)
    expect(inside.roadCutoff).toBeGreaterThan(outside.roadCutoff)
  })
})

describe('도로주행 공사 구간 배치 및 안내', () => {
  it('A~D 모든 노선에 회전·신호·터널·길가 차량과 겹치지 않는 45m 공사 구간이 배치된다', () => {
    for (const track of roadTracks) {
      expect(track.workZone).toBeDefined()
      const [w0, w1] = track.workZone!
      expect(w1 - w0).toBe(45)
      for (const q of track.turns) expect(w1 < q.start - 20 || w0 > q.end + 20).toBe(true)
      for (const u of [...track.city!.signals, track.city!.crossing]) expect(w1 < u - 20 || w0 > u + 20).toBe(true)
      for (const v of track.vans!) expect(Math.abs(v - (w0 + 22))).toBeGreaterThan(50)
    }
  })

  it('연습 모드에서는 공사 구간 접근 시 서행 안내를 보여 주고 실전에서는 숨긴다', () => {
    const track = roadTracks[0]
    const [w0] = track.workZone!
    const baseCfg: Config = {
      test: 'road',
      mode: 'practice',
      license: '1a',
      seed: 5,
      section: -1,
      route: 0,
      voice: false,
      inspection: 4,
      weather: 'clear',
    }
    const check = (mode: Config['mode']) => {
      const run = driver({ track, cfg: { ...baseCfg, mode } }, roadItems)
      const s = w0 - 20
      const a = Object.assign(vehicle('1a'), track.at(s), { v: 10, rpm: 1400 })
      run.state.s = s
      run.advance(a, { ...controls(), ignition: 'on', seatbelt: true }, { left: 0, right: 0 })
      return run.flags.advice
    }
    expect(check('practice')).toContain('공사')
    expect(check('exam')).toBe('')
  })
})

describe('실수–학과 문제은행 연계 복습', () => {
  it('감점 항목별 관련 보통면허 학과 문항을 중복 없이 추천한다', () => {
    expect(relatedTheoryQuestions([], allItemById, bank)).toEqual([])
    const zoneQs = relatedTheoryQuestions(['road_dq_zone'], allItemById, bank, 8)
    expect(zoneQs.length).toBeGreaterThanOrEqual(5)
    expect(zoneQs.length).toBeLessThanOrEqual(8)
    expect(zoneQs.every((q) => q.group === 'common' && q.type !== 'video')).toBe(true)
    expect(zoneQs.some((q) => q.topics.includes('어린이·보호구역') || q.text.includes('어린이'))).toBe(true)

    const emergencyQs = relatedTheoryQuestions(['road_dq_emergency', 'skill_slope'], allItemById, bank, 10)
    expect(new Set(emergencyQs.map((q) => q.id)).size).toBe(emergencyQs.length)
    expect(emergencyQs.length).toBe(10)
  })
})
