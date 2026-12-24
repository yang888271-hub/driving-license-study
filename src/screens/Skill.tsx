import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, ClipboardCheck, Gamepad2, HelpCircle, History, Keyboard, Map } from 'lucide-react'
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
      <section className="card">
        <span className="chip bg-blue-soft text-blue">합격선 {m.passScore}점 · 100점에서 감점</span>
        <h2 className="text-xl font-extrabold mt-2">3D 장내기능 시뮬레이션</h2>
        <p className="text-sub text-sm mt-0.5">1~3코스 전체 실전, 직각주차·경사로 밀착 코칭, 자유 주행을 바로 연습하세요.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
          <button className="btn btn-main" onClick={() => go('/sim?test=skill')}>
            <Gamepad2 size={18} />시뮬레이션 시작
          </button>
          <button className="btn" onClick={() => go('/skill/log')}>
            <ClipboardCheck size={18} />자가채점 기록
          </button>
        </div>
      </section>
      <nav className="card p-0 divide-y divide-line overflow-hidden" aria-label="기능 메뉴">
        <MenuRow icon={<Keyboard size={19} />} to="/sim/dev" title="출발 연습장" desc="키보드와 터치로 평지·경사 반클러치 출발 익히기" />
        <MenuRow icon={<Map size={19} />} to="/skill/course" title="코스 익히기" desc="순서대로 동작, 감점, 실격 조건과 내 메모 정리" />
        <MenuRow icon={<History size={19} />} to="/skill/logs" title="연습 기록" desc={n ? `모두 ${n}회 기록했어요` : '점수 비교와 자주 나온 실수'} badge={n ? `${n}회` : undefined} />
        <button
          className="group w-full text-left flex items-center gap-3.5 py-3.5 px-4 transition-colors hover:bg-sunk/70"
          onClick={() => startDrill('practice', '기능 감점 퀴즈', shuffle(criteria.skill.items).map(i => i.id))}
        >
          <span className="size-10 rounded-xl bg-blue-soft/85 text-blue grid place-items-center shrink-0"><HelpCircle size={19} /></span>
          <span className="flex-1 min-w-0">
            <span className="font-bold text-[0.97rem] block">감점 퀴즈</span>
            <span className="text-sub text-xs sm:text-sm block mt-0.5">이 실수는 몇 점 감점일까요? {criteria.skill.items.length}문제</span>
          </span>
          <ChevronRight size={18} className="text-sub shrink-0 transition-transform group-hover:translate-x-0.5" />
        </button>
      </nav>
      <p className="text-xs text-sub px-1">{m.lawRef} 기준 · {m.checked} 현행 별표 대조 완료</p>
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
    <Page title="코스 익히기" back="/skill" actions={<button className="btn min-h-9 px-3 text-sm" onClick={() => setEdit(!edit)}>{edit ? '완료' : '순서 바꾸기'}</button>}>
      {edit ? (
        <>
          <p className="text-sub text-sm">시험장마다 코스 순서가 달라요. 다니는 곳의 안내도에 맞춰 바꿔 두세요.</p>
          <ol className="card p-0 divide-y divide-line overflow-hidden">{courses.map((x, k) => (
            <li key={x.id} className="flex items-center pl-4 pr-2 py-1.5">
              <span className="font-extrabold text-blue tabular-nums w-7">{k + 1}</span>
              <span className="flex-1 font-semibold">{x.name}</span>
              <button className="btn-icon" disabled={k === 0} onClick={() => swap(k, k - 1)} aria-label={`${x.name} 위로`}><ArrowUp size={18} /></button>
              <button className="btn-icon" disabled={k === courses.length - 1} onClick={() => swap(k, k + 1)} aria-label={`${x.name} 아래로`}><ArrowDown size={18} /></button>
            </li>))}</ol>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3"><div className="flex-1"><Lane value={((i + 1) / courses.length) * 100} label="코스 진행" /></div><span className="text-sub font-bold tabular-nums text-xs">{i + 1} / {courses.length}</span></div>
          <article className="card" key={c.id}>
            <h2 className="text-2xl font-extrabold">{c.name}</h2><p className="text-sub text-sm mt-1">{c.summary}</p>
            <h3 className="font-bold text-sm text-sub mt-5 mb-2.5">동작 순서</h3>
            <ol className="space-y-2.5">{c.steps.map((s, k) => <li key={s} className="flex gap-3 items-start"><span className="size-6 shrink-0 rounded-full bg-blue-soft text-blue grid place-items-center text-xs font-extrabold tabular-nums mt-0.5">{k + 1}</span><span>{s}</span></li>)}</ol>
            {c.manual && LICENSE[settings.licenseType].manual && <p className="mt-4 rounded-xl bg-amber-soft text-amber px-3.5 py-2.5 text-sm"><b>수동 차량 팁</b> · {c.manual}</p>}
            <h3 className="font-bold text-sm text-sub mt-5 mb-1.5">감점·실격 조건</h3>
            <ul className="divide-y divide-line">{items.map(it => (
              <li key={it.id} className="py-2.5 flex gap-3 items-start">
                <span className={`chip shrink-0 mt-0.5 tabular-nums ${it.disqualify ? 'bg-red-soft text-red' : 'bg-sunk text-red'}`}>{it.disqualify ? '실격' : `−${it.penalty}점`}</span>
                <span><b className="text-[0.95rem]">{it.name}</b><span className="block text-sm text-sub mt-0.5">{it.condition}</span></span>
              </li>))}</ul>
            <CourseNote id={c.id} />
          </article>
          <div className="flex gap-2 sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4">
            <button className="btn flex-1 float-bar disabled:opacity-100 disabled:text-sub" disabled={i === 0} onClick={() => { setI(i - 1); scrollTo(0, 0) }}><ArrowLeft size={18} />이전</button>
            {i < courses.length - 1 ? <button className="btn btn-main flex-1 float-bar" onClick={() => { setI(i + 1); scrollTo(0, 0) }}>다음<ArrowRight size={18} /></button>
              : <button className="btn btn-main flex-1 float-bar" onClick={() => go('/skill')}>다 봤어요</button>}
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
    <label className="block mt-5 pt-4 border-t border-line">
      <span className="font-bold text-sm">내 메모</span>
      <textarea className="field mt-1.5 py-2.5" rows={3} disabled={text === undefined} placeholder="예: 어깨가 노란 선과 맞으면 핸들을 끝까지 돌리기" value={text ?? ''} onChange={e => { setText(e.target.value); void setKv(`note:${id}`, e.target.value) }} />
      <span className="text-xs text-sub mt-1 block">입력하는 대로 자동 저장돼요.</span>
    </label>
  )
}
