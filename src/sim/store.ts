import { db } from '../lib/db'
import { ymd } from '../lib/date'
import { scoreMarks } from '../lib/marks'
import type { TestItem } from '../lib/types'
import type { Sample, Summary } from './core/run'
import { marks } from './judge/events'

export async function save(summary: Summary, frames: Sample[], items: TestItem[], course: string) {
  const { cfg, paused } = summary
  const list = marks(summary.events)
  const row = {
    test: cfg.test,
    date: ymd(),
    marks: list,
    ...scoreMarks(list, items),
    course,
    source: 'sim' as const,
    summary,
    createdAt: Date.now(),
    memo: paused ? '일시정지 사용' : '',
  }
  try {
    return await db.transaction('rw', db.logs, db.simRuns, async () => {
      const simId = await db.simRuns.add({ frames })
      const ids = await db.simRuns.orderBy('id').reverse().offset(20).primaryKeys()
      await db.simRuns.bulkDelete(ids)
      return db.logs.add({ ...row, simId })
    })
  } catch {
    return db.logs.add(row)
  }
}
