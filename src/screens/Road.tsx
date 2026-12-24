import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CarFront, ClipboardCheck, History, Layers } from 'lucide-react'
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
      <section className="card">
        <span className="chip bg-blue-soft text-blue">합격선 {m.passScore}점 · 100점에서 감점</span>
        <h2 className="text-xl font-extrabold mt-2">3D 도로주행 시뮬레이션</h2>
        <p className="text-sub text-sm mt-0.5">가상 도시 A~D 노선, 터널·날씨·돌발 상황과 8가지 상황 연습을 실전처럼 달려 보세요.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
          <button className="btn btn-main" onClick={() => go('/sim?test=road')}>
            <CarFront size={18} />시뮬레이션 시작
          </button>
          <button className="btn" onClick={() => go('/road/log')}>
            <ClipboardCheck size={18} />주행 기록 추가
          </button>
        </div>
      </section>
      <nav className="card p-0 divide-y divide-line overflow-hidden" aria-label="도로주행 메뉴">
        <MenuRow icon={<Layers size={19} />} to="/road/cards" title="감점 기준 카드·퀴즈" desc={`감점 ${criteria.road.items.filter(i => !i.disqualify).length}개, 실격 ${criteria.road.items.filter(i => i.disqualify).length}개`} />
        <MenuRow icon={<History size={19} />} to="/road/logs" title="연습 기록·통계" desc={n ? `모두 ${n}회 기록했어요` : '회차별 점수와 자주 나온 실수'} badge={n ? `${n}회` : undefined} />
      </nav>
      <p className="text-xs text-sub px-1">{m.lawRef} 기준 · {m.checked} 현행 별표 대조 완료</p>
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
      <section className="card space-y-3">
        <Pick label="분류" value={cat} onChange={setCat} options={[{ v: 'must', label: '실격·10점 먼저' }, ...cats.map(c => ({ v: c, label: c })), { v: 'all', label: '전체' }]} />
        <button className="btn btn-main w-full" onClick={() => startDrill('practice', `${title} 감점 퀴즈`, shuffle(list).map(i => i.id))}>{title} 퀴즈 {list.length}문제 풀기</button>
      </section>
      <ul className="grid sm:grid-cols-2 gap-2.5">{list.map(i => (
        <li key={i.id} className={`card flex gap-3 items-start ${i.disqualify ? 'border-red/50 bg-red-soft/55' : ''}`}>
          <span className={`chip shrink-0 mt-0.5 tabular-nums font-extrabold ${i.disqualify ? 'bg-red text-white' : i.penalty === 10 ? 'bg-red-soft text-red' : 'bg-sunk text-ink'}`}>{i.disqualify ? '실격' : `−${i.penalty}점`}</span>
          <div><h2 className="font-bold text-[0.95rem] leading-snug">{i.name}</h2><p className="text-xs sm:text-sm text-sub mt-1 leading-relaxed">{i.condition}</p></div>
        </li>))}</ul>
    </Page>
  )
}
