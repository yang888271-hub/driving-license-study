import { db } from './db'
import { ymd } from './date'

const TABLES = ['attempts', 'cards', 'logs', 'bookmarks', 'kv'] as const
export interface Backup { app: 'license-study'; format: 1; exportedAt: string; data: Record<(typeof TABLES)[number], unknown[]> }

export async function exportAll(): Promise<Backup> {
  const data = {} as Backup['data']
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return { app: 'license-study', format: 1, exportedAt: new Date().toISOString(), data }
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const DATE = /^\d{4}-\d{2}-\d{2}$/
const VALID: Record<(typeof TABLES)[number], (r: Record<string, unknown>) => boolean> = {
  attempts: r => ['mock', 'practice', 'review'].includes(r.mode as string) && typeof r.finishedAt === 'number' &&
    Array.isArray(r.answers) && r.answers.every(a => isObj(a) && typeof a.questionId === 'string' && Array.isArray(a.chosen) && typeof a.correct === 'boolean'),
  cards: r => typeof r.refId === 'string' && Number.isInteger(r.box) && (r.box as number) >= 1 && (r.box as number) <= 5 && DATE.test(String(r.nextDue)),
  logs: r => ['skill', 'road'].includes(r.test as string) && DATE.test(String(r.date)) && typeof r.score === 'number' &&
    Array.isArray(r.marks) && r.marks.every(m => isObj(m) && typeof m.itemId === 'string' && typeof m.count === 'number'),
  bookmarks: r => typeof r.id === 'string',
  kv: r => typeof r.key === 'string' && 'value' in r,
}
/** 파일 전체를 먼저 검사하고, 문제가 없을 때만 바꿔요. */
export function parseBackup(text: string): Backup {
  let j: unknown
  try { j = JSON.parse(text) } catch { throw new Error('JSON 파일이 아니에요. 이 앱에서 내보낸 파일을 골라 주세요.') }
  if (!isObj(j) || j.app !== 'license-study' || !isObj(j.data)) throw new Error('이 앱에서 내보낸 기록 파일이 아니에요.')
  if (j.format !== 1) throw new Error('더 새로운 버전에서 만든 파일이에요. 앱을 새로고침한 뒤 다시 시도해 주세요.')
  for (const t of TABLES) {
    const rows = j.data[t]
    if (!Array.isArray(rows) || !rows.every(r => isObj(r) && VALID[t](r))) throw new Error(`파일의 ${t} 부분이 손상돼 있어서 가져오지 않았어요.`)
  }
  return j as unknown as Backup
}
export const importAll = (b: Backup) => db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
  for (const t of TABLES) { await db.table(t).clear(); await db.table(t).bulkPut(b.data[t]) }
})
export const resetAll = () => db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
  for (const t of TABLES) await db.table(t).clear()
})
export async function downloadBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(await exportAll())], { type: 'application/json' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `면허기록_${ymd()}.json` })
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
