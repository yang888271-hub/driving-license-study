import { describe, expect, it } from 'vitest'
import type { Question, ReviewCard, TestItem } from '../src/lib/types'
import { gradeMock, isCorrect, pickEven, pickReal, REAL_SLOTS } from '../src/lib/exam'
import { isDue, markRight, markWrong } from '../src/lib/leitner'
import { rankMistakes, scoreMarks } from '../src/lib/marks'
import { addDays, dday, diffDays } from '../src/lib/date'
import { predictScore, streak, theoryStats } from '../src/lib/stats'
import bankFile from '../public/data/questions.json'
import skillFile from '../public/data/skill_test.json'
import roadFile from '../public/data/road_test.json'

const bank = bankFile.questions as unknown as Question[]
const skill = { items: skillFile.items as TestItem[] }, road = { items: roadFile.items as TestItem[] }
const byId = new Map(bank.map(q => [q.id, q]))

describe('모의고사', () => {
  it('실전 구성은 유형별 문항 수와 배점대로, 중복 없이 40문항 100점', () => {
    for (let i = 0; i < 50; i++) {
      const p = pickReal(bank, { pointsPerType: REAL_SLOTS, includeVideo: true })
      expect(new Set(p.ids).size).toBe(40)
      expect(p.points.reduce((a, b) => a + b)).toBe(100)
      const n = (t: string) => p.ids.filter(id => byId.get(id)!.type === t).length
      expect([n('text1'), n('text2'), n('photo'), n('illust'), n('sign'), n('video')]).toEqual([17, 4, 7, 6, 5, 1])
      expect(p.ids.every(id => byId.get(id)!.group === 'common')).toBe(true)
    }
  })
  it('동영상을 빼면 문장형으로 바꾸되 40문항 100점은 그대로', () => {
    const p = pickReal(bank, { pointsPerType: REAL_SLOTS, includeVideo: false })
    expect(new Set(p.ids).size).toBe(40)
    expect(p.points.reduce((a, b) => a + b)).toBe(100)
    expect(p.ids.some(id => byId.get(id)!.type === 'video')).toBe(false)
  })
  it('균등 구성 40문항은 문항당 2.5점', () => {
    const p = pickEven(bank, 40, false)
    expect(p.points.every(x => x === 2.5)).toBe(true)
    expect(new Set(p.ids).size).toBe(40)
  })
  it('정답이 2개면 둘 다, 그것만 골라야 정답', () => {
    const q = bank.find(x => x.answer.length === 2)!
    const other = [1, 2, 3, 4].find(n => !q.answer.includes(n))!
    expect(isCorrect(q, [...q.answer].reverse())).toBe(true)
    expect(isCorrect(q, [q.answer[0]])).toBe(false)
    expect(isCorrect(q, [...q.answer, other])).toBe(false)
    expect(isCorrect(q, [])).toBe(false)
  })
  it('점수는 배점 비율로 환산', () => {
    const r = (correct: boolean, points: number) => ({ questionId: 'x', chosen: [1], correct, points })
    expect(gradeMock([r(true, 2), r(false, 3), r(true, 5)])).toBe(70)
    expect(gradeMock(Array.from({ length: 40 }, (_, i) => r(i < 28, 2.5)))).toBe(70)
    expect(gradeMock(Array.from({ length: 60 }, () => r(true, 100 / 60)))).toBe(100)
    expect(gradeMock([])).toBe(0)
  })
})

describe('간격 반복', () => {
  it('틀리면 1번 상자, 다음 날 다시 나와요', () => {
    const c = markWrong(undefined, 'q0001', '2026-12-23')
    expect(c).toMatchObject({ box: 1, nextDue: '2026-12-24', wrongCount: 1, learned: 0 })
    expect(isDue(c, '2026-12-23')).toBe(false)
    expect(isDue(c, '2026-12-24')).toBe(true)
  })
  it('맞히면 1·2·4·8·16일 간격으로 올라가고 5번에서 맞히면 익힘', () => {
    let c: ReviewCard = markWrong(undefined, 'q', '2026-12-23')
    const gaps: number[] = []
    for (let i = 0; i < 4; i++) { const day = c.nextDue; c = markRight(c, day); gaps.push(diffDays(day, c.nextDue)) }
    expect(gaps).toEqual([2, 4, 8, 16]); expect(c.box).toBe(5)
    c = markRight(c, c.nextDue)
    expect(c.learned).toBe(1); expect(isDue(c, '2099-01-01')).toBe(false)
    expect(markWrong(c, 'q', '2027-02-01')).toMatchObject({ box: 1, learned: 0, wrongCount: 2 })
  })
})

describe('자가채점', () => {
  const s = skill.items, r = road.items
  it('100 − Σ(감점 × 횟수), 실격은 점수와 별개', () => {
    expect(scoreMarks([], s)).toEqual({ score: 100, disqualified: false })
    expect(scoreMarks([{ itemId: 'skill_lane', count: 1 }, { itemId: 'skill_engine', count: 1 }], s)).toEqual({ score: 80, disqualified: false })
    expect(scoreMarks([{ itemId: 'skill_time', count: 3 }], s).score).toBe(91)
    expect(scoreMarks([{ itemId: 'skill_dq_belt', count: 1 }], s)).toEqual({ score: 100, disqualified: true })
    expect(scoreMarks([{ itemId: 'road_29', count: 12 }], r).score).toBe(0)
  })
  it('자주 나온 실수 순위', () => {
    const log = (marks: { itemId: string; count: number }[]) => ({ test: 'road' as const, date: '2026-12-01', course: '', marks, score: 0, disqualified: false, memo: '', createdAt: 0 })
    const x = rankMistakes([log([{ itemId: 'road_30', count: 1 }]), log([{ itemId: 'road_30', count: 2 }, { itemId: 'road_01', count: 5 }])], r)
    expect(x.map(a => [a.item.id, a.rounds, a.times])).toEqual([['road_30', 2, 3], ['road_01', 1, 5]])
  })
})

describe('날짜·통계', () => {
  it('달·해를 넘어가도 맞아요', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(dday('2026-12-25', '2026-12-23')).toBe('D-2'); expect(dday('2026-12-23', '2026-12-23')).toBe('D-DAY'); expect(dday('2026-12-20', '2026-12-23')).toBe('D+3')
  })
  it('안 고른 문항은 푼 것으로 세지 않고, 연속 학습일을 세요', () => {
    const at = new Date(2026, 11, 23, 12).getTime()
    const st = theoryStats([{ mode: 'mock', startedAt: at, finishedAt: at, score: 0, passed: false, answers: [{ questionId: 'q0001', chosen: [], correct: false }, { questionId: 'q0002', chosen: [2], correct: true }] }], byId)
    expect(st.solved).toBe(1)
    const prev = (d: string) => addDays(d, -1)
    expect(streak(new Map([['2026-12-23', 1], ['2026-12-22', 1]]), '2026-12-23', prev)).toBe(2)
    expect(streak(new Map([['2026-12-22', 1]]), '2026-12-23', prev)).toBe(1)
    expect(streak(new Map([['2026-12-20', 1]]), '2026-12-23', prev)).toBe(0)
    expect(predictScore(st.byType, { pointsPerType: REAL_SLOTS, includeVideo: false })).toBeNull()
  })
})

describe('데이터', () => {
  it('1,136문항이 모두 형식에 맞아요', () => {
    expect(bank).toHaveLength(1136)
    expect(new Set(bank.map(q => q.id)).size).toBe(1136)
    for (const q of bank) {
      expect(q.choices.length).toBeGreaterThanOrEqual(4)
      expect(q.answer.length).toBeGreaterThan(0)
      expect(q.answer.every(a => a >= 1 && a <= q.choices.length)).toBe(true)
      expect(q.text && q.choices.every(Boolean)).toBeTruthy()
      if (['photo', 'illust', 'sign'].includes(q.type)) expect(q.image).toBeTruthy()
    }
  })
  it('별표 26은 감점 46개(5·7·10점)·실격 11개, 별표 24는 실격 7개', () => {
    const p = road.items.filter(i => !i.disqualify)
    expect(p).toHaveLength(46); expect(road.items.length - p.length).toBe(11)
    // 별표 26 원문(2026-02-24 개정)의 1~46번 감점을 순서대로 옮긴 값
    const law = [5, 7, 10, 5, 10, 7, 7, 7, 7, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 7, 7, 7, 7, 7, 7, 7, 5, 10, 7, 7, 7, 7, 7, 7, 7, 10, 10, 7, 7, 7, 7, 10, 5, 5, 5]
    expect(p.map(i => i.penalty)).toEqual(law)
    expect(skill.items.filter(i => i.disqualify)).toHaveLength(7)
  })
})
