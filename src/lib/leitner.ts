import type { ReviewCard } from './types'
import { addDays } from './date'

/** 상자 1~5 의 복습 간격(일). 5번 상자에서 맞히면 '익힘'으로 빠져요. */
export const INTERVALS = [1, 2, 4, 8, 16]

export function markWrong(prev: ReviewCard | undefined, refId: string, today: string, now = Date.now()): ReviewCard {
  return { refId, box: 1, nextDue: addDays(today, INTERVALS[0]), wrongCount: (prev?.wrongCount ?? 0) + 1, lastSeen: now, learned: 0 }
}
export function markRight(card: ReviewCard, today: string, now = Date.now()): ReviewCard {
  if (card.box >= 5) return { ...card, learned: 1, lastSeen: now }
  const box = card.box + 1
  return { ...card, box, nextDue: addDays(today, INTERVALS[box - 1]), lastSeen: now }
}
export const isDue = (c: ReviewCard, today: string) => !c.learned && c.nextDue <= today
