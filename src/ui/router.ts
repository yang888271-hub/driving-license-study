import { useSyncExternalStore } from 'react'
const read = () => location.hash.replace(/^#/, '') || '/'
export const go = (path: string, replace = false) => {
  if (replace) location.replace('#' + path); else location.hash = path
}
export function useRoute() {
  const raw = useSyncExternalStore(cb => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb) }, read)
  const [path, query = ''] = raw.split('?')
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(query) }
}
