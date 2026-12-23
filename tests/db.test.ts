import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addWrong, appendAnswer, db, getKv, patchSettings, reviewResult } from '../src/lib/db'
import { exportAll, importAll, parseBackup, resetAll } from '../src/lib/backup'
import { addDays, ymd } from '../src/lib/date'

beforeEach(resetAll)
describe('저장소', () => {
  it('오답 담기 → 복습에서 맞히면 2번 상자, 틀리면 1번 상자', async () => {
    await addWrong(['q0001', 'q0002']); await addWrong(['q0001'])
    expect((await db.cards.get('q0001'))!.wrongCount).toBe(2)
    await reviewResult('q0001', true); await reviewResult('q0002', false)
    expect(await db.cards.get('q0001')).toMatchObject({ box: 2, nextDue: addDays(ymd(), 2) })
    expect(await db.cards.get('q0002')).toMatchObject({ box: 1, wrongCount: 2 })
  })
  it('연습 답안은 한 기록에 이어서 쌓여요', async () => {
    const r = { questionId: 'q0001', chosen: [1], correct: true }
    const id = await appendAnswer(null, 'practice', '전체', r)
    expect(await appendAnswer(id, 'practice', '전체', r)).toBe(id)
    expect((await db.attempts.get(id))!.answers).toHaveLength(2)
  })
  it('내보내고 초기화한 뒤 가져오면 그대로 돌아와요', async () => {
    await addWrong(['q0001']); await patchSettings({ licenseType: '2a' })
    await db.logs.add({ test: 'road', date: '2026-12-23', course: 'A', marks: [{ itemId: 'road_30', count: 2 }], score: 86, disqualified: false, memo: '', createdAt: 1 })
    const before = await exportAll(), text = JSON.stringify(before)
    await resetAll(); expect(await db.cards.count()).toBe(0)
    await importAll(parseBackup(text))
    expect((await exportAll()).data).toEqual(before.data)
    expect(await getKv('settings')).toMatchObject({ licenseType: '2a' })
  })
  it('잘못된 파일은 기록을 건드리지 않고 거절해요', async () => {
    await addWrong(['q0001'])
    expect(() => parseBackup('hello')).toThrow(); expect(() => parseBackup('{"a":1}')).toThrow()
    const b = await exportAll()
    expect(() => parseBackup(JSON.stringify({ ...b, data: { ...b.data, cards: [{ refId: 'x', box: 9, nextDue: 'z' }] } }))).toThrow(/cards/)
    expect(await db.cards.count()).toBe(1)
  })
})
