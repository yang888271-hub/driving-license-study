import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import Dexie from 'dexie'
import { db } from '../../src/lib/db'
import { parseBackup, exportAll, importAll } from '../../src/lib/backup'
import { save } from '../../src/sim/store'
it('버전 1 기록과 백업을 유지하고 영상은 최근 20회만 보관', async () => {
  const old = new Dexie('license-study')
  old
    .version(1)
    .stores({
      attempts: '++id, mode, finishedAt',
      cards: 'refId, nextDue, box',
      logs: '++id, test, date',
      bookmarks: 'id',
      kv: 'key',
    })
  await old.table('logs').add({ test: 'skill', date: '2026-10-01', score: 87, marks: [], createdAt: 1 })
  old.close()
  await db.open()
  expect((await db.logs.get(1))?.score).toBe(87)
  const backup = await exportAll()
  const { simRuns, ...data } = backup.data
  expect(simRuns).toEqual([])
  const parsed = parseBackup(JSON.stringify({ ...backup, format: 1, data }))
  await importAll(parsed)
  expect((await db.logs.get(1))?.score).toBe(87)
  for (let i = 0; i < 21; i++)
    await save(
      {
        events: [],
        cfg: {
          license: i === 20 ? '2m' : '1a',
          mode: 'exam',
          section: -1,
          test: 'skill',
          seed: i,
          inspection: 0,
          voice: false,
          route: 0,
        },
        paused: false,
        duration: 10,
        phase: 0,
      },
      [],
      [],
      '기능',
    )
  expect(await db.logs.count()).toBe(22)
  expect(await db.simRuns.count()).toBe(20)
  expect(await db.simRuns.get(1)).toBeUndefined()
  const restored = parseBackup(JSON.stringify(await exportAll()))
  expect(restored.data.simRuns).toEqual([])
  expect(restored.data.logs.at(-1)).toMatchObject({ summary: { cfg: { license: '2m' } } })
  expect(() => parseBackup(JSON.stringify({ ...backup, data }))).toThrow()
})
