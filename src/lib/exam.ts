import type { AnswerRecord, License, Question, QType, Settings, Slot } from './types'

export const TYPE_LABEL: Record<QType, string> = {
  text1: '문장형 1답', text2: '문장형 2답', photo: '사진형', illust: '일러스트형', sign: '안전표지형', video: '동영상형',
}
export const TYPES = Object.keys(TYPE_LABEL) as QType[]
export const SUBJECTS = ['교통법규', '안전운전', '표지', '신호'] as const

/** 실제 시험 구성(2025년 2월 개편 기준, 합계 40문항 100점). 설정에서 바꿀 수 있어요. */
export const REAL_SLOTS: Record<QType, Slot> = {
  text1: { count: 17, points: 2 }, text2: { count: 4, points: 3 }, photo: { count: 7, points: 3 },
  illust: { count: 6, points: 3 }, sign: { count: 5, points: 2 }, video: { count: 1, points: 5 },
}
export const LICENSE: Record<License, { label: string; pass: number; manual: boolean }> = {
  '1m': { label: '1종 보통 (수동)', pass: 70, manual: true },
  '1a': { label: '1종 보통 (자동)', pass: 70, manual: false },
  '2m': { label: '2종 보통 (수동)', pass: 60, manual: true },
  '2a': { label: '2종 보통 (자동)', pass: 60, manual: false },
}

export function shuffle<T>(xs: readonly T[], rnd: () => number = Math.random): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
export interface Paper { ids: string[]; points: number[] }

/** 실전 구성: 유형별 문항 수·배점대로 뽑아요. 동영상을 뺄 때는 같은 배점의 문장형으로 바꿔요. */
export function pickReal(bank: Question[], s: Pick<Settings, 'pointsPerType' | 'includeVideo'>, rnd = Math.random): Paper {
  const pool = shuffle(bank.filter(q => q.group === 'common'), rnd)
  const used = new Set<string>()
  const out: [string, number][] = []
  for (const t of TYPES) {
    const { count, points } = s.pointsPerType[t]
    const from: QType = t === 'video' && !s.includeVideo ? 'text1' : t
    const got = pool.filter(q => q.type === from && !used.has(q.id)).slice(0, count)
    got.forEach(q => { used.add(q.id); out.push([q.id, points]) })
  }
  return { ids: out.map(x => x[0]), points: out.map(x => x[1]) }
}
/** 균등 구성: 유형을 가리지 않고 무작위로 뽑고 문항당 같은 점수를 줘요(40문항이면 2.5점). */
export function pickEven(bank: Question[], n: number, includeVideo: boolean, rnd = Math.random): Paper {
  const pool = shuffle(bank.filter(q => q.group === 'common' && (includeVideo || q.type !== 'video')), rnd).slice(0, n)
  return { ids: pool.map(q => q.id), points: pool.map(() => 100 / pool.length) }
}

/** 정답이 여러 개면 모두, 그리고 그것만 골라야 정답이에요. */
export const isCorrect = (q: Question, chosen: number[]) =>
  chosen.length === q.answer.length && q.answer.every(a => chosen.includes(a))

/** 100점 만점 환산(배점 합이 100이 아니어도 비율로 계산), 소수 첫째 자리까지 */
export function gradeMock(answers: AnswerRecord[]) {
  const total = answers.reduce((s, a) => s + (a.points ?? 0), 0)
  const got = answers.reduce((s, a) => s + (a.correct ? a.points ?? 0 : 0), 0)
  return total ? Math.round((got / total) * 1000) / 10 : 0
}
