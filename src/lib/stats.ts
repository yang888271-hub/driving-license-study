import type { Attempt, Question, QType, Settings } from './types'
import { SUBJECTS, TYPES } from './exam'
import { ymd } from './date'

export interface Rate { total: number; right: number }
export const pct = (r: Rate) => (r.total ? Math.round((r.right / r.total) * 100) : 0)

export function theoryStats(attempts: Attempt[], byId: Map<string, Question>) {
  const bySubject = Object.fromEntries(SUBJECTS.map(s => [s, { total: 0, right: 0 }])) as Record<string, Rate>
  const byType = Object.fromEntries(TYPES.map(t => [t, { total: 0, right: 0 }])) as Record<QType, Rate>
  const seen = new Map<string, Rate>()
  const days = new Map<string, number>()
  for (const a of attempts) {
    const day = ymd(new Date(a.finishedAt))
    for (const r of a.answers) {
      if (!r.chosen.length) continue // 고르지 않은 문항은 푼 것으로 세지 않아요
      days.set(day, (days.get(day) ?? 0) + 1)
      const q = byId.get(r.questionId)
      if (!q) continue
      const s = seen.get(q.id) ?? { total: 0, right: 0 }
      seen.set(q.id, s)
      for (const x of [s, bySubject[q.subject], byType[q.type]]) { x.total++; if (r.correct) x.right++ }
    }
  }
  const solved = [...seen.keys()].filter(id => byId.get(id)?.group === 'common').length
  const mostWrong = [...seen].map(([id, r]) => ({ q: byId.get(id)!, wrong: r.total - r.right, total: r.total }))
    .filter(x => x.wrong > 0).sort((a, b) => b.wrong - a.wrong || b.wrong / b.total - a.wrong / a.total).slice(0, 10)
  return { bySubject, byType, seen, solved, mostWrong, days }
}

/** 유형별 정답률 × 실제 배점으로 계산한 예상 점수. 유형마다 5문항 이상 풀었을 때만 보여 줘요. */
export function predictScore(byType: Record<QType, Rate>, s: Pick<Settings, 'pointsPerType' | 'includeVideo'>) {
  let got = 0, all = 0
  for (const t of TYPES) {
    const { count, points } = s.pointsPerType[t]
    if (!count) continue
    const r = byType[t === 'video' && !s.includeVideo ? 'text1' : t]
    if (r.total < 5) return null
    got += count * points * (r.right / r.total); all += count * points
  }
  return all ? Math.round((got / all) * 100) : null
}

/** 오늘(또는 어제)까지 이어진 연속 학습일 */
export function streak(days: Map<string, number>, today: string, prev: (d: string) => string) {
  let d = days.has(today) ? today : prev(today), n = 0
  while (days.has(d)) { n++; d = prev(d) }
  return n
}
