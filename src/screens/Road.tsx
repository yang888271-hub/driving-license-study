import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ClipboardCheck, History, Layers } from 'lucide-react'
import { db } from '../lib/db'
import { shuffle } from '../lib/exam'
import { Page, Pick } from '../ui/kit'
import { useData } from '../ui/data'
import { go } from '../ui/router'
import { MenuRow } from './Theory'
import { startDrill } from './Drill'

export default function Road() {
  const { criteria } = useData()
  const m = criteria.road.meta
  const n = useLiveQuery(() => db.logs.where('test').equals('road').count()) ?? 0
  return (
    <Page title="도로주행">
      <section className="card"><p className="text-sub text-sm">합격선 {m.passScore}점 · 100점에서 감점</p><h2 className="h2 mt-0.5">오늘 주행은 어땠나요?</h2>
        <button className="btn btn-main w-full mt-3" onClick={() => go('/road/log')}><ClipboardCheck size={18} />주행 기록 추가</button></section>
      <nav className="card p-0 divide-y divide-line" aria-label="도로주행 메뉴">
        <MenuRow icon={<ClipboardCheck />} to="/sim?test=road" title="실전 시뮬레이션" desc="가상 도시 A~D 노선 · 8가지 상황 연습" />
        <MenuRow icon={<Layers />} to="/road/cards" title="감점 기준 카드·퀴즈" desc={`감점 ${criteria.road.items.filter(i => !i.disqualify).length}개, 실격 ${criteria.road.items.filter(i => i.disqualify).length}개`} />
        <MenuRow icon={<History />} to="/road/logs" title="연습 기록·통계" desc={n ? `${n}회 기록했어요` : '회차별 점수와 자주 나온 실수'} />
      </nav>
      <p className="text-sm text-sub">{m.lawRef} 기준이에요. {m.checked}에 현행 별표와 같은지 확인했어요.</p>
    </Page>
  )
}

export function RoadCards() {
  const { items } = useData().criteria.road
  const [cat, setCat] = useState('must')
  const cats = useMemo(() => [...new Set(items.filter(i => !i.disqualify).map(i => i.category))], [items])
  const list = useMemo(() => {
    const xs = cat === 'must' ? items.filter(i => i.disqualify || i.penalty === 10) : cat === 'all' ? items : items.filter(i => i.category === cat)
    return [...xs].sort((a, b) => Number(b.disqualify) - Number(a.disqualify) || b.penalty - a.penalty)
  }, [items, cat])
  const title = cat === 'must' ? '실격·10점' : cat === 'all' ? '전체' : cat
  return (
    <Page title="감점 기준" back="/road">
      <Pick label="분류" value={cat} onChange={setCat} options={[{ v: 'must', label: '실격·10점 먼저' }, ...cats.map(c => ({ v: c, label: c })), { v: 'all', label: '전체' }]} />
      <button className="btn btn-main w-full" onClick={() => startDrill('practice', `${title} 감점 퀴즈`, shuffle(list).map(i => i.id))}>{title} 퀴즈 {list.length}문제 풀기</button>
      <ul className="grid sm:grid-cols-2 gap-2">{list.map(i => (
        <li key={i.id} className={`card flex gap-3 ${i.disqualify ? 'border-red bg-red-soft' : ''}`}>
          <span className={`w-12 shrink-0 font-extrabold tabular-nums text-lg leading-snug ${i.disqualify || i.penalty === 10 ? 'text-red' : 'text-ink'}`}>{i.disqualify ? '실격' : `−${i.penalty}`}</span>
          <div><h2 className="font-bold leading-snug">{i.name}</h2><p className="text-sm text-sub mt-0.5">{i.condition}</p></div>
        </li>))}</ul>
    </Page>
  )
}
