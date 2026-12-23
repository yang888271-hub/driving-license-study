import type { TestItem } from '../../lib/types'
import type { Point } from '../core/track'
export interface Incident {
  itemId: string
  t: number
  x: number
  y: number
  s: number
  value: string
  limit: string
  section: number
}
export function recorder(items: TestItem[]) {
  const by = new Map(items.map((i) => [i.id, i]))
  const events: Incident[] = []
  const seen = new Set<string>()
  let active = new Set<string>()
  function frame(t: number, p: Point, s: number, section: number) {
    const next = new Set<string>(),
      previous = active
    active = next
    return (itemId: string, value: string, limit: string, key = itemId) => {
      const it = by.get(itemId)
      if (!it) throw Error(itemId)
      if (next.has(key)) return
      next.add(key)
      if (previous.has(key) || (!it.repeatable && seen.has(itemId))) return
      seen.add(itemId)
      events.push({ itemId, t, x: p.x, y: p.y, s, value, limit, section })
    }
  }
  return { events, frame }
}
export function marks(events: Incident[]) {
  const counts = new Map<string, number>()
  for (const e of events) counts.set(e.itemId, (counts.get(e.itemId) ?? 0) + 1)
  return Array.from(counts, ([itemId, count]) => ({ itemId, count }))
}
