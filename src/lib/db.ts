import Dexie, { type EntityTable, type Table } from 'dexie'
import type { AnswerRecord, Attempt, PracticeLog, ReviewCard, Settings } from './types'
import { REAL_SLOTS } from './exam'
import { markRight, markWrong } from './leitner'
import { ymd } from './date'

export const db = new Dexie('license-study') as Dexie & {
  simRuns: EntityTable<import('../sim/core/run').Run,'id'>
  attempts: EntityTable<Attempt, 'id'>
  cards: Table<ReviewCard, string>
  logs: EntityTable<PracticeLog, 'id'>
  bookmarks: Table<{ id: string; at: number }, string>
  kv: Table<{ key: string; value: unknown }, string>
}
db.version(1).stores({ attempts: '++id, mode, finishedAt', cards: 'refId, nextDue, box', logs: '++id, test, date', bookmarks: 'id', kv: 'key' })

db.version(2).stores({simRuns:'++id'})
export const DEFAULTS: Settings = {
  licenseType: '1m',
  examDates: { theory: '', skill: '', road: '' },
  examPassed: { theory: false, skill: false, road: false },
  pointsPerType: REAL_SLOTS, includeVideo: false, theme: 'system', textSize: 'normal',
}
export const getKv = async <T,>(key: string) => (await db.kv.get(key))?.value as T | undefined
export const setKv = (key: string, value: unknown) => db.kv.put({ key, value })
export const delKv = (key: string) => db.kv.delete(key)

export const mergeSettings = (s?: Partial<Settings>): Settings => ({
  ...DEFAULTS, ...s,
  examDates: { ...DEFAULTS.examDates, ...s?.examDates },
  examPassed: { ...DEFAULTS.examPassed, ...s?.examPassed },
  pointsPerType: { ...DEFAULTS.pointsPerType, ...s?.pointsPerType },
})
export const patchSettings = (p: Partial<Settings>) => db.transaction('rw', db.kv, async () => {
  await setKv('settings', { ...mergeSettings(await getKv('settings')), ...p })
})

/** 모의고사·연습·퀴즈에서 틀린 문항을 오답 상자 1번에 넣어요. */
export const addWrong = (ids: string[]) => db.transaction('rw', db.cards, async () => {
  const today = ymd()
  for (const id of ids) await db.cards.put(markWrong(await db.cards.get(id), id, today))
})
export const reviewResult = (id: string, right: boolean) => db.transaction('rw', db.cards, async () => {
  const c = await db.cards.get(id), today = ymd()
  if (right) { if (c) await db.cards.put(markRight(c, today)) } else await db.cards.put(markWrong(c, id, today))
})
/** 연습·복습은 한 문항 풀 때마다 바로 저장해서, 중간에 나가도 기록이 남아요. */
export const appendAnswer = (attemptId: number | null, mode: 'practice' | 'review', title: string, r: AnswerRecord) =>
  db.transaction('rw', db.attempts, async () => {
    const now = Date.now()
    const a = attemptId != null ? await db.attempts.get(attemptId) : undefined
    if (a) { await db.attempts.put({ ...a, answers: [...a.answers, r], finishedAt: now }); return a.id! }
    return (await db.attempts.add({ mode, title, startedAt: now, finishedAt: now, answers: [r], score: null, passed: null })) as number
  })
