import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { BankMeta, Criteria, Question, Settings, TestItem, TestKind } from '../lib/types'
import { db, getKv, mergeSettings } from '../lib/db'
import { ymd } from '../lib/date'
import { saveImages } from '../lib/offline'

interface Data {
  bank: Question[]; meta: BankMeta; byId: Map<string, Question>
  criteria: Record<TestKind, Criteria>; itemById: Map<string, TestItem>
  settings: Settings; today: string
}
const Ctx = createContext<Data>(null!)
export const useData = () => useContext(Ctx)

const load = async (name: string) => {
  const r = await fetch(`./data/${name}.json`)
  if (!r.ok) throw new Error(`${name}.json (${r.status})`)
  return r.json()
}
/** 자정을 넘기면 오늘 날짜를 바꿔서 복습 목록도 함께 갱신해요. */
function useToday() {
  const [d, set] = useState(ymd())
  useEffect(() => {
    const f = () => set(ymd())
    const t = setInterval(f, 30000); document.addEventListener('visibilitychange', f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) }
  }, [])
  return d
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [files, setFiles] = useState<{ q: { meta: BankMeta; questions: Question[] }; skill: Criteria; road: Criteria }>()
  const [err, setErr] = useState('')
  const today = useToday()
  const settings = useLiveQuery(async () => mergeSettings(await getKv<Settings>('settings')))
  useEffect(() => {
    Promise.all([load('questions'), load('skill_test'), load('road_test')])
      .then(([q, skill, road]) => setFiles({ q, skill, road })).catch(e => setErr(String(e.message ?? e)))
    db.open().catch(() => setErr('이 브라우저에서 기록 저장소를 열 수 없어요. 시크릿 창이라면 일반 창에서 열어 주세요.'))
  }, [])
  useEffect(() => {
    if (!files) return
    const srcs = [...new Set(files.q.questions.flatMap(q => [q.image, q.explanationImage].flatMap(i => i ? [i.src] : [])))]
    const f = () => void saveImages(srcs)
    f(); addEventListener('online', f); return () => removeEventListener('online', f)
  }, [files])
  useEffect(() => {
    if (!settings) return
    const el = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => { el.dataset.theme = settings.theme === 'system' ? (mq.matches ? 'dark' : 'light') : settings.theme }
    apply(); el.dataset.size = settings.textSize
    mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply)
  }, [settings])
  const value = useMemo(() => files && settings && ({
    bank: files.q.questions, meta: files.q.meta, byId: new Map(files.q.questions.map(q => [q.id, q])),
    criteria: { skill: files.skill, road: files.road },
    itemById: new Map([...files.skill.items, ...files.road.items].map(i => [i.id, i])), settings, today,
  }), [files, settings, today])
  if (err) return (
    <div className="mx-auto max-w-md p-6 pt-20 text-center">
      <p className="font-bold text-lg">문제 데이터를 불러오지 못했어요</p>
      <p className="text-sub mt-1">{err}</p>
      <button className="btn btn-main mt-4" onClick={() => location.reload()}>다시 불러오기</button>
    </div>
  )
  if (!value) return <p className="p-10 text-center text-sub" role="status">문제를 불러오는 중…</p>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
