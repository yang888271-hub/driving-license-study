import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { db } from '../lib/db'
import { INTERVALS, isDue } from '../lib/leitner'
import { diffDays } from '../lib/date'
import { Empty, Page, Pick } from '../ui/kit'
import { useData } from '../ui/data'
import { startDrill, startReview } from './Drill'

export default function Review() {
  const { today, byId, itemById } = useData()
  const cards = useLiveQuery(() => db.cards.toArray())
  const [tab, setTab] = useState<number>(-1)
  const [show, setShow] = useState(30)
  if (!cards) return null
  const due = cards.filter(c => isDue(c, today)), learned = cards.filter(c => c.learned)
  const list = cards.filter(c => (tab === -1 ? isDue(c, today) : tab === 0 ? c.learned : !c.learned && c.box === tab)).sort((a, b) => a.nextDue.localeCompare(b.nextDue) || b.wrongCount - a.wrongCount)
  const when = (d: string) => { const n = diffDays(today, d); return n <= 0 ? '오늘' : n === 1 ? '내일' : `${n}일 뒤` }
  return (
    <Page title="오답노트" back="/theory">
      <section className="card">
        <p className="text-3xl font-extrabold tabular-nums">{due.length}<span className="text-lg text-sub font-bold">개 오늘 복습</span></p>
        <button className="btn btn-main w-full mt-3" disabled={!due.length} onClick={startReview}>{due.length ? '복습 시작하기' : '오늘 복습할 것이 없어요'}</button>
        <div className="grid grid-cols-6 gap-1.5 mt-4 text-center">
          {[1, 2, 3, 4, 5].map(b => (
            <button
              key={b}
              type="button"
              onClick={() => { setTab(b); setShow(30) }}
              aria-pressed={tab === b}
              className={`rounded-xl py-2 transition ${tab === b ? 'bg-blue-soft ring-1.5 ring-blue text-blue' : 'bg-sunk hover:bg-line/50'}`}
            >
              <p className="font-extrabold tabular-nums">{cards.filter(c => !c.learned && c.box === b).length}</p>
              <p className="text-[11px] text-sub">{b}번<br />{INTERVALS[b - 1]}일</p>
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setTab(0); setShow(30) }}
            aria-pressed={tab === 0}
            className={`rounded-xl py-2 transition ${tab === 0 ? 'bg-green-soft ring-1.5 ring-green' : 'bg-green-soft/70 hover:bg-green-soft'}`}
          >
            <p className="font-extrabold tabular-nums text-green">{learned.length}</p>
            <p className="text-[11px] text-green">익힘<br />완료</p>
          </button>
        </div>
        <p className="text-xs text-sub mt-2.5">맞히면 다음 상자로, 틀리면 1번 상자로 가요. 상자를 누르면 해당 목록을 바로 볼 수 있어요.</p>
      </section>
      {cards.length === 0 ? <Empty title="아직 틀린 문항이 없어요">모의고사, 연습, 감점 퀴즈에서 틀리면 여기에 모여요.</Empty> : (
        <>
          <Pick label="상자별로 보기" value={tab} onChange={v => { setTab(v); setShow(30) }} options={[{ v: -1, label: '오늘' }, ...[1, 2, 3, 4, 5].map(v => ({ v, label: `${v}번` })), { v: 0, label: '익힘' }]} />
          {list.length === 0 ? <Empty title="이 상자는 비어 있어요" /> : (
            <>
              <button className="btn w-full" onClick={() => startDrill('practice', '골라서 연습', list.map(c => c.refId))}>이 목록 {list.length}개 연습하기</button>
              <ul className="card p-0 divide-y divide-line">
                {list.slice(0, show).map(c => {
                  const q = byId.get(c.refId), it = itemById.get(c.refId)
                  return (
                    <li key={c.refId} className="flex items-center gap-2 pl-4 pr-1 py-2.5">
                      <div className="flex-1 min-w-0"><p className="line-clamp-2">{q ? `${q.no}. ${q.text}` : it ? `${it.test === 'road' ? '[도로주행]' : '[기능]'} ${it.name}` : c.refId}</p>
                        <p className="text-sm text-sub">{c.learned ? '익힘' : `${c.box}번 상자 · ${when(c.nextDue)}`} · {c.wrongCount}번 틀림</p></div>
                      <button className="btn-icon" aria-label="오답노트에서 빼기" onClick={() => { if (window.confirm('이 문항을 오답노트에서 뺄까요?')) void db.cards.delete(c.refId) }}><Trash2 size={18} /></button>
                    </li>
                  )
                })}
              </ul>
              {list.length > show && <button className="btn w-full" onClick={() => setShow(show + 50)}>더 보기</button>}
            </>
          )}
        </>
      )}
    </Page>
  )
}
