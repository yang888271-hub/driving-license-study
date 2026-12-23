import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import type { PracticeLog, TestItem, TestKind } from '../lib/types'
import { db } from '../lib/db'
import { rankMistakes, scoreMarks } from '../lib/marks'
import { shortDate, ymd } from '../lib/date'
import { Bar, Empty, Page, ScoreSign, Stepper } from '../ui/kit'
import { useData } from '../ui/data'
import { go } from '../ui/router'

const LABEL = { skill: '기능시험', road: '도로주행' }

/** F6 기능시험 자가채점 · F8 도로주행 연습 기록 */
export function LogForm({ test, id }: { test: TestKind; id?: number }) {
  const { criteria } = useData()
  const { items, meta } = criteria[test]
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [date, setDate] = useState(ymd())
  const [course, setCourse] = useState('')
  const [memo, setMemo] = useState('')
  const [old, setOld] = useState<PracticeLog>()
  const courses = useLiveQuery(async () => [...new Set((await db.logs.where('test').equals(test).toArray()).map(l => l.course).filter(Boolean))], [test]) ?? []
  useEffect(() => {
    if (id == null) return
    void db.logs.get(id).then(l => { if (l) { setOld(l); setDate(l.date); setCourse(l.course); setMemo(l.memo); setCounts(Object.fromEntries(l.marks.map(m => [m.itemId, m.count]))) } })
  }, [id])
  const marks = Object.entries(counts).filter(([, c]) => c > 0).map(([itemId, count]) => ({ itemId, count }))
  const { score, disqualified } = scoreMarks(marks, items)
  const pass = !disqualified && score >= meta.passScore
  const cats = useMemo(() => {
    const m = new Map<string, TestItem[]>()
    for (const i of items) if (!i.disqualify) m.set(i.category, [...(m.get(i.category) ?? []), i])
    return [...m]
  }, [items])
  const dq = items.filter(i => i.disqualify)
  const set = (k: string, n: number) => setCounts(c => ({ ...c, [k]: n }))
  const save = async () => {
    const row = { test, date, course: course.trim(), marks, score, disqualified, memo: memo.trim(), createdAt: old?.createdAt ?? Date.now() }
    if (old) await db.logs.put({ ...row, id: old.id }); else await db.logs.add(row)
    go(`/${test}/logs`, true)
  }
  const Row = ({ i }: { i: TestItem }) => {
    const c = counts[i.id] ?? 0
    return i.repeatable ? (
      <div className="flex items-center gap-2 py-2">
        <div className="flex-1 min-w-0"><p className="font-semibold">{i.name} <span className="text-red text-sm tabular-nums">−{i.penalty}</span></p><p className="text-sm text-sub">{i.condition}</p></div>
        <Stepper value={c} onChange={n => set(i.id, n)} label={i.name} />
      </div>
    ) : (
      <label className="flex items-start gap-3 py-2.5">
        <input type="checkbox" className="size-5 mt-0.5 shrink-0 accent-red" checked={c > 0} onChange={e => set(i.id, e.target.checked ? 1 : 0)} />
        <span className="flex-1"><span className="font-semibold">{i.name} {!i.disqualify && <span className="text-red text-sm tabular-nums">−{i.penalty}</span>}</span><span className="text-sm text-sub block">{i.condition}</span></span>
      </label>
    )
  }
  return (
    <Page title={old ? '기록 고치기' : test === 'skill' ? '기능 자가채점' : '주행 기록 추가'} back={old ? `/${test}/logs` : `/${test}`}>
      <section className="card grid sm:grid-cols-2 gap-3">
        <label><span className="text-sm font-semibold text-sub">연습 날짜</span><input type="date" className="field mt-1" value={date} max={ymd()} onChange={e => e.target.value && setDate(e.target.value)} /></label>
        <label><span className="text-sm font-semibold text-sub">{test === 'road' ? '코스 이름' : '연습 장소·코스'}</span><input className="field mt-1" list="courses" placeholder={test === 'road' ? '예: A코스' : '예: 학원 1코스'} value={course} onChange={e => setCourse(e.target.value)} /></label>
        <datalist id="courses">{courses.map(c => <option key={c} value={c} />)}</datalist>
      </section>
      <section className="card border-red">
        <h2 className="h2 text-red">실격 항목</h2><p className="text-sm text-sub">하나라도 체크하면 점수와 상관없이 불합격이에요.</p>
        <div className="divide-y divide-line mt-1">{dq.map(i => <div key={i.id}>{Row({ i })}</div>)}</div>
      </section>
      {cats.map(([cat, xs]) => {
        const lost = xs.reduce((s, i) => s + i.penalty * (counts[i.id] ?? 0), 0)
        return (
          <details key={cat} className="card py-0" open={test === 'skill' || undefined}>
            <summary className="flex items-center gap-3 min-h-13 font-bold"><span className="flex-1">{cat} <span className="text-sub font-medium text-sm">{xs.length}항목</span></span>{lost > 0 && <span className="text-red tabular-nums">−{lost}</span>}</summary>
            <div className="divide-y divide-line border-t border-line pb-2">{xs.map(i => <div key={i.id}>{Row({ i })}</div>)}</div>
          </details>
        )
      })}
      <label className="card block"><span className="text-sm font-semibold text-sub">메모</span><textarea className="field mt-1 py-2" rows={3} placeholder="다음에 고칠 점을 적어 두세요" value={memo} onChange={e => setMemo(e.target.value)} /></label>
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-4 card flex items-center gap-3 shadow-lg py-3">
        <ScoreSign score={score} passed={pass} size="sm" label={disqualified ? '실격' : undefined} />
        <p className="flex-1 leading-tight"><b className={pass ? 'text-blue' : 'text-red'}>{disqualified ? '실격' : pass ? '합격' : '불합격'}</b><span className="block text-sm text-sub">합격선 {meta.passScore}점</span></p>
        <button className="btn btn-main" onClick={save}>저장하기</button>
      </div>
    </Page>
  )
}

export function LogList({ test }: { test: TestKind }) {
  const { criteria, itemById } = useData()
  const { items, meta } = criteria[test]
  const [filter,setFilter]=useState('all')
  const all = useLiveQuery(async () => (await db.logs.where('test').equals(test).toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), [test])
  const logs=all?.filter(l=>filter==='all'||(l.source??'manual')===filter)
  if (!logs) return null
  const rank = rankMistakes(logs, items).slice(0, 8)
  const passed = (l: PracticeLog) => !l.disqualified && l.score >= meta.passScore
  const dqRounds = logs.filter(l => l.disqualified).length
  const diff = logs.length > 1 ? logs[0].score - logs[1].score : null
  return (
    <Page title={`${LABEL[test]} 연습 기록`} back={`/${test}`} actions={<button className="btn btn-main" onClick={() => go(`/${test}/log`)}>기록 추가</button>}>
      <select className="field" aria-label="기록 종류" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">전체 기록</option><option value="manual">직접 기록</option><option value="sim">시뮬레이션</option></select>
      {logs.length === 0 ? <Empty title="아직 연습 기록이 없어요">연습이 끝나면 실수한 항목을 체크해서 점수를 확인해 보세요.</Empty> : (
        <>
          <section className="card grid grid-cols-3 text-center divide-x divide-line">
            <div><p className="text-sm text-sub">연습</p><p className="text-xl font-extrabold tabular-nums">{logs.length}회</p></div>
            <div><p className="text-sm text-sub">지난번보다</p><p className="text-xl font-extrabold tabular-nums">{diff == null ? '–' : diff > 0 ? `+${diff}점` : `${diff}점`}</p></div>
            <div><p className="text-sm text-sub">실격 회차</p><p className={`text-xl font-extrabold tabular-nums ${dqRounds ? 'text-red' : ''}`}>{dqRounds}회</p></div>
          </section>
          {rank.length > 0 && (
            <section className="card"><h2 className="h2 mb-2">자주 나온 실수</h2>
              <ol className="space-y-3">{rank.map((r, i) => (
                <li key={r.item.id}><div className="flex gap-2 text-[0.9375rem] mb-1"><span className="font-bold tabular-nums w-5">{i + 1}</span><span className="flex-1">{r.item.name}{r.item.disqualify && <span className="chip bg-red-soft text-red ml-1.5">실격</span>}</span>
                  <span className="text-sub text-sm tabular-nums">{logs.length}회 중 {r.rounds}회{r.lost > 0 && ` · 모두 −${r.lost}점`}</span></div><Bar value={(r.rounds / logs.length) * 100} tone="red" /></li>))}</ol>
            </section>
          )}
          <ul className="space-y-2">{logs.map(l => (
            <li key={l.id} className="card flex gap-3">
              <ScoreSign score={l.score} passed={passed(l)} size="sm" label={l.disqualified ? '실격' : undefined} />
              <div className="flex-1 min-w-0">
                <p className="font-bold">{l.source==='sim'&&<a className="chip text-blue" href={'#/sim/result/'+l.id}>시뮬레이션 · 결과 보기</a>} {shortDate(l.date)}{l.course && ` · ${l.course}`} <span className={`text-sm ${passed(l) ? 'text-blue' : 'text-red'}`}>{l.disqualified ? '실격' : passed(l) ? '합격' : '불합격'}</span></p>
                <p className="text-sm text-sub">{l.marks.length ? l.marks.map(m => `${itemById.get(m.itemId)?.name ?? '알 수 없는 항목'}${m.count > 1 ? ` ${m.count}번` : ''}`).join(', ') : '실수 없음'}</p>
                {l.memo && <p className="text-sm mt-1 whitespace-pre-line">{l.memo}</p>}
              </div>
              <div className="flex flex-col -my-2 -mr-2">
                {l.source!=='sim'&&<button className="btn-icon" aria-label="기록 고치기" onClick={() => go(`/${test}/log/${l.id}`)}><Pencil size={17} /></button>}
                <button className="btn-icon" aria-label="기록 지우기" onClick={() => { if (window.confirm(`${shortDate(l.date)} 기록을 지울까요? 되돌릴 수 없어요.`)) void db.transaction('rw',db.logs,db.simRuns,async()=>{await db.logs.delete(l.id!);if(l.simId)await db.simRuns.delete(l.simId)}) }}><Trash2 size={17} /></button>
              </div>
            </li>))}</ul>
        </>
      )}
    </Page>
  )
}
