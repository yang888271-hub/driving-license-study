import type { Mark, PracticeLog, TestItem } from './types'

/** 100 − Σ(감점 × 횟수). 0점 아래로는 내려가지 않고, 실격 항목이 하나라도 있으면 점수와 상관없이 불합격이에요. */
export function scoreMarks(marks: Mark[], items: TestItem[]) {
  const by = new Map(items.map(i => [i.id, i]))
  let score = 100, disqualified = false
  for (const m of marks) {
    const it = by.get(m.itemId)
    if (!it || m.count <= 0) continue
    if (it.disqualify) disqualified = true
    else score -= it.penalty * m.count
  }
  return { score: Math.max(0, score), disqualified }
}
/** 자주 나온 실수: 나온 회차 수 → 누적 횟수 순 */
export function rankMistakes(logs: PracticeLog[], items: TestItem[]) {
  const by = new Map(items.map(i => [i.id, i]))
  const acc = new Map<string, { item: TestItem; times: number; rounds: number; lost: number }>()
  for (const l of logs) for (const m of l.marks) {
    const item = by.get(m.itemId)
    if (!item || m.count <= 0) continue
    const a = acc.get(m.itemId) ?? { item, times: 0, rounds: 0, lost: 0 }
    a.times += m.count; a.rounds++; a.lost += item.penalty * m.count
    acc.set(m.itemId, a)
  }
  return [...acc.values()].sort((a, b) => Number(b.item.disqualify) - Number(a.item.disqualify) || b.rounds - a.rounds || b.times - a.times || b.lost - a.lost)
}
