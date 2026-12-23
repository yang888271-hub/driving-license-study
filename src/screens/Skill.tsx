import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ClipboardCheck, Keyboard, HelpCircle, History, Route } from 'lucide-react'
import { db, getKv, setKv } from '../lib/db'
import { LICENSE, shuffle } from '../lib/exam'
import type { Course } from '../lib/types'
import { Lane, Page } from '../ui/kit'
import { useData } from '../ui/data'
import { go } from '../ui/router'
import { MenuRow } from './Theory'
import { startDrill } from './Drill'

function useCourses() {
  const { criteria } = useData()
  const all = criteria.skill.courses!
  const order = useLiveQuery(async () => (await getKv<string[]>('courseOrder')) ?? null)
  if (order === undefined) return undefined
  const known = (order ?? []).map(id => all.find(c => c.id === id)).filter((c): c is Course => !!c)
  return [...known, ...all.filter(c => !known.includes(c))]
}

export default function Skill() {
  const { criteria } = useData()
  const n = useLiveQuery(() => db.logs.where('test').equals('skill').count()) ?? 0
  const m = criteria.skill.meta
  return (
    <Page title="기능시험">
      <section className="card"><p className="text-sub text-sm">합격선 {m.passScore}점 · 100점에서 감점</p><h2 className="h2 mt-0.5">연습이 끝났다면 바로 채점해 보세요</h2>
        <button className="btn btn-main w-full mt-3" onClick={() => go('/skill/log')}><ClipboardCheck size={18} />자가채점하기</button></section>
      <nav className="card p-0 divide-y divide-line" aria-label="기능 메뉴">
        <MenuRow icon={<Route />} to="/sim?test=skill" title="실전 시뮬레이션" desc="전체 시험 · 코스별 연습 · 자유 주행" />
        <MenuRow icon={<Keyboard />} to="/sim/dev" title="출발 연습장" desc="키보드와 터치로 평지·경사 출발 연습" />
        <MenuRow icon={<Route />} to="/skill/course" title="코스 익히기" desc="순서대로 동작, 감점, 실격 조건 보기" />
        <MenuRow icon={<History />} to="/skill/logs" title="연습 기록" desc={n ? `${n}회 기록했어요` : '점수 비교와 자주 나온 실수'} />
        <button className="w-full text-left flex items-center gap-3 py-3.5 px-4" onClick={() => startDrill('practice', '기능 감점 퀴즈', shuffle(criteria.skill.items).map(i => i.id))}>
          <span className="text-blue"><HelpCircle /></span><span><span className="font-bold block">감점 퀴즈</span><span className="text-sub text-sm block">이 실수는 몇 점 감점일까요? {criteria.skill.items.length}문제</span></span>
        </button>
      </nav>
      <p className="text-sm text-sub">{m.lawRef} 기준이에요. {m.checked}에 현행 별표와 같은지 확인했어요.</p>
    </Page>
  )
}

export function CourseCards() {
  const { itemById, settings } = useData()
  const courses = useCourses()
  const [i, setI] = useState(0)
  const [edit, setEdit] = useState(false)
  if (!courses) return null
  const c = courses[i]
  const swap = (a: number, b: number) => { const ids = courses.map(x => x.id); [ids[a], ids[b]] = [ids[b], ids[a]]; void setKv('courseOrder', ids) }
  const items = c.items.map(id => itemById.get(id)!)
  return (
    <Page title="코스 익히기" back="/skill" actions={<button className="btn" onClick={() => setEdit(!edit)}>{edit ? '완료' : '순서 바꾸기'}</button>}>
      {edit ? (
        <>
          <p className="text-sub">시험장마다 코스 순서가 달라요. 다니는 곳의 안내도에 맞춰 바꿔 두세요.</p>
          <ol className="card p-0 divide-y divide-line">{courses.map((x, k) => (
            <li key={x.id} className="flex items-center pl-4 pr-1 py-1"><span className="font-bold tabular-nums w-7">{k + 1}</span><span className="flex-1">{x.name}</span>
              <button className="btn-icon" disabled={k === 0} onClick={() => swap(k, k - 1)} aria-label={`${x.name} 위로`}><ArrowUp size={18} /></button>
              <button className="btn-icon" disabled={k === courses.length - 1} onClick={() => swap(k, k + 1)} aria-label={`${x.name} 아래로`}><ArrowDown size={18} /></button></li>))}</ol>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3"><div className="flex-1"><Lane value={((i + 1) / courses.length) * 100} label="코스 진행" /></div><span className="text-sub font-semibold tabular-nums text-sm">{i + 1} / {courses.length}</span></div>
          <article className="card" key={c.id}>
            <h2 className="text-2xl font-extrabold">{c.name}</h2><p className="text-sub mt-0.5">{c.summary}</p>
            <h3 className="font-bold mt-4 mb-2">동작 순서</h3>
            <ol className="space-y-2">{c.steps.map((s, k) => <li key={s} className="flex gap-3"><span className="size-6 shrink-0 rounded-full bg-blue text-on-blue grid place-items-center text-sm font-bold tabular-nums">{k + 1}</span>{s}</li>)}</ol>
            {c.manual && LICENSE[settings.licenseType].manual && <p className="mt-3 rounded-lg bg-amber-soft text-amber px-3 py-2 text-[0.9375rem]"><b>수동 차량</b> {c.manual}</p>}
            <h3 className="font-bold mt-5 mb-1">감점·실격 조건</h3>
            <ul className="divide-y divide-line">{items.map(it => (
              <li key={it.id} className="py-2 flex gap-3"><span className={`w-12 shrink-0 font-extrabold tabular-nums text-red`}>{it.disqualify ? '실격' : `−${it.penalty}`}</span><span><b>{it.name}</b><span className="block text-sm text-sub">{it.condition}</span></span></li>))}</ul>
            <CourseNote id={c.id} />
          </article>
          <div className="flex gap-2 sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-4">
            <button className="btn flex-1 shadow-lg disabled:opacity-100 disabled:text-sub" disabled={i === 0} onClick={() => { setI(i - 1); scrollTo(0, 0) }}><ArrowLeft size={18} />이전</button>
            {i < courses.length - 1 ? <button className="btn btn-main flex-1 shadow-lg" onClick={() => { setI(i + 1); scrollTo(0, 0) }}>다음<ArrowRight size={18} /></button>
              : <button className="btn btn-main flex-1 shadow-lg" onClick={() => go('/skill')}>다 봤어요</button>}
          </div>
        </>
      )}
    </Page>
  )
}

function CourseNote({ id }: { id: string }) {
  const [text, setText] = useState<string>()
  useEffect(() => { void getKv<string>(`note:${id}`).then(v => setText(v ?? '')) }, [id])
  return (
    <label className="block mt-4"><span className="font-bold">내 메모</span>
      <textarea className="field mt-1.5 py-2" rows={3} disabled={text === undefined} placeholder="예: 어깨가 노란 선과 맞으면 핸들을 끝까지 돌리기" value={text ?? ''} onChange={e => { setText(e.target.value); void setKv(`note:${id}`, e.target.value) }} />
      <span className="text-sm text-sub">쓰는 대로 저장돼요.</span></label>
  )
}
