import { useSyncExternalStore } from 'react'

/** 문항 그림은 서비스 워커가 하나씩 받으면 너무 느려서, 화면에서 동시에 받아 같은 저장소에 넣어요. */
declare const __IMG_CACHE__: string
export type Offline = { state: 'off' | 'saving' | 'paused' | 'ready'; done: number; total: number }
let now: Offline = { state: 'off', done: 0, total: 0 }
const subs = new Set<() => void>()
const set = (p: Partial<Offline>) => { now = { ...now, ...p }; subs.forEach(f => f()) }
export const useOffline = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => now)

let failed = false, running = false
/** 서비스 워커를 쓸 수 없는 브라우저에서는 준비 상태를 보여 주지 않아요. */
export const offlineUnavailable = () => { failed = true; set({ state: 'off' }) }

export async function saveImages(srcs: string[]) {
  if (!import.meta.env.PROD || !('caches' in window) || !('serviceWorker' in navigator) || failed || running) return
  running = true
  try {
    for (const k of await caches.keys()) if (k.startsWith('q-img-') && k !== __IMG_CACHE__) await caches.delete(k)
    const cache = await caches.open(__IMG_CACHE__)
    const have = new Set((await cache.keys()).map(r => r.url))
    const todo = srcs.filter(s => !have.has(new URL(s, document.baseURI).href))
    let done = srcs.length - todo.length, bad = 0
    if (!failed) set({ state: todo.length ? 'saving' : now.state, done, total: srcs.length })
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let s = todo.pop(); s; s = todo.pop()) {
        if (!navigator.onLine) { bad++; break }
        try { const r = await fetch(s); if (!r.ok) throw 0; await cache.put(s, r); done++; if (!failed) set({ done }) } catch { bad++ }
      }
    }))
    if (bad) { if (!failed) set({ state: 'paused' }); return }
    await navigator.serviceWorker.ready
    if (!failed) set({ state: 'ready' })
  } catch { offlineUnavailable() } finally { running = false }
}
