import { useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { DrillSession, Question, TestItem } from '../lib/types'
import { addWrong, appendAnswer, db, getKv, reviewResult, setKv } from '../lib/db'
import { isCorrect, shuffle } from '../lib/exam'
import { INTERVALS, isDue } from '../lib/leitner'
import { ymd } from '../lib/date'
import { Empty, Lane, Page } from '../ui/kit'
import { useData } from '../ui/data'
import { go } from '../ui/router'
import { QuestionView, toggleChoice } from '../ui/QuestionView'

/** 연습·오답 다시 풀기·감점 퀴즈·간격 반복 복습이 모두 이 화면을 같이 써요. */
export async function startDrill(mode: 'practice' | 'review', title: string, ids: string[]) {
  await setKv('drill', { mode, title, ids, idx: 0, attemptId: null, correct: 0, done: 0 } satisfies DrillSession)
  if (location.hash === '#/drill') dispatchEvent(new Event('drill-restart')); else go('/drill')
}
export async function startReview() {
  const today = ymd()
  const due = (await db.cards.toArray()).filter(c => isDue(c, today))
  await startDrill('review', '오늘 복습', shuffle(due).sort((a, b) => a.box - b.box).map(c => c.refId))
}

const PENALTIES = { road: [5, 7, 10, 0], skill: [3, 5, 10, 15, 0] }
const penaltyLabel = (n: number) => (n === 0 ? '실격' : `${n}점`)

function ItemQuiz({ item, chosen, onChoose, reveal }: { item: TestItem; chosen: number[]; onChoose: (n: number) => void; reveal: boolean }) {
  return (
    <article>
      <div className="flex gap-1.5"><span className="chip">{item.test === 'road' ? '도로주행' : '기능시험'}</span>{reveal && <span className="chip">{item.category}</span>}</div>
      <p className="text-sub mt-3">이 상황은 몇 점 감점일까요?</p>
      <h2 className="text-[1.1875rem] leading-relaxed font-bold mt-1 mb-4">{item.condition}</h2>
      <div className="grid grid-cols-2 gap-2">
        {PENALTIES[item.test].map(p => {
          const on = chosen.includes(p), right = item.penalty === p
          return (
            <button key={p} disabled={reveal} aria-pressed={on} onClick={() => onChoose(p)}
              className={`min-h-16 rounded-lg border-2 text-lg font-extrabold ${reveal ? (right ? 'border-green bg-green-soft' : on ? 'border-red bg-red-soft' : 'border-line') : on ? 'border-blue bg-blue-soft' : 'border-line bg-card'}`}>
              {penaltyLabel(p)}{reveal && right && <span className="block text-xs text-green">정답</span>}{reveal && on && !right && <span className="block text-xs text-red">내가 고름</span>}
            </button>
          )
        })}
      </div>
      {reveal && <section className="mt-4 border-l-4 border-blue pl-3">
        <h3 className="font-bold">{item.name}</h3>
        <p className="text-[0.9375rem]">{item.disqualify ? '하나라도 해당하면 점수와 상관없이 바로 실격이에요.' : `한 번에 ${item.penalty}점 감점이에요.${item.test === 'road' ? ' 여러 번 하면 그때마다 감점될 수 있어요.' : ''}`}</p>
        {item.tip && <p className="text-[0.9375rem] mt-1">{item.tip}</p>}
        <p className="text-sm text-sub mt-1">{item.lawRef}</p>
      </section>}
    </article>
  )
}

export default function Drill() {
  const { byId, itemById, today } = useData()
  const [s, setS] = useState<DrillSession | null>()
  const [pos, setPos] = useState(0)
  const [chosen, setChosen] = useState<number[]>([])
  const [result, setResult] = useState<{ right: boolean; note: string } | null>(null)
  const [finished, setFinished] = useState(false)
  const [wrongIds, setWrongIds] = useState<string[]>([])
  const [remain, setRemain] = useState(0)
  const busy = useRef(false)

  const loadSession = async () => {
    const d = (await getKv<DrillSession>('drill')) ?? null
    setS(d); setPos(d?.idx ?? 0); setChosen([]); setResult(null); setWrongIds([]); setFinished(!!d && d.idx >= d.ids.length)
  }
  useEffect(() => { void loadSession(); addEventListener('drill-restart', loadSession); return () => removeEventListener('drill-restart', loadSession) }, [])
  useEffect(() => { if (finished) void db.cards.toArray().then(cs => setRemain(cs.filter(c => isDue(c, today)).length)) }, [finished, today])

  const ref = s?.ids[pos]
  const q: Question | undefined = ref ? byId.get(ref) : undefined
  const item: TestItem | undefined = ref ? itemById.get(ref) : undefined

  const grade = async (picked: number[]) => {
    if (!s || !ref || result || busy.current) return
    busy.current = true
    const right = q ? isCorrect(q, picked) : picked[0] === item!.penalty
    let note = ''
    if (s.mode === 'review') {
      const before = await db.cards.get(ref)
      await reviewResult(ref, right)
      note = !right ? '1번 상자로 돌아갔어요. 내일 다시 나와요.' : before && before.box >= 5 ? '익힘으로 옮겼어요. 복습 목록에서 빠져요.' : `${before!.box + 1}번 상자로 올라갔어요. ${INTERVALS[before!.box]}일 뒤에 다시 나와요.`
    } else if (!right) { await addWrong([ref]); note = '오답노트에 담았어요. 내일부터 복습에 나와요.' }
    const attemptId = await appendAnswer(s.attemptId, s.mode, s.title, { questionId: ref, chosen: picked, correct: right })
    const next = { ...s, attemptId, idx: pos + 1, done: s.done + 1, correct: s.correct + Number(right) }
    await setKv('drill', next)
    setS(next); setChosen(picked); setResult({ right, note }); if (!right) setWrongIds(w => [...w, ref])
    busy.current = false
  }
  const next = () => {
    if (!s) return
    setChosen([]); setResult(null); scrollTo(0, 0)
    if (pos + 1 >= s.ids.length) setFinished(true); else setPos(pos + 1)
  }
  const choose = (n: number) => {
    if (result) return
    if (item) return void grade([n])
    if (!q) return
    const c = toggleChoice(q, chosen, n); setChosen(c)
    if (q.answer.length === 1) void grade(c)
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const n = Number(e.key)
      if (q && n >= 1 && n <= q.choices.length) choose(n)
      else if (item && n >= 1 && n <= PENALTIES[item.test].length) choose(PENALTIES[item.test][n - 1])
      else if (e.key === 'ArrowRight' && result) next()
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  })
  if (s === undefined) return null
  const home = s?.mode === 'review' ? '/review' : ref && itemById.has(s!.ids[0]) ? `/${itemById.get(s!.ids[0])!.test}` : '/theory'
  if (!s || s.ids.length === 0) return <Page title={s?.title ?? '연습'} back="/theory"><Empty title="풀 문항이 없어요"><button className="btn mt-3" onClick={() => go('/theory/practice')}>연습 고르기</button></Empty></Page>
  if (finished) {
    const p = s.done ? Math.round((s.correct / s.done) * 100) : 0
    return (
      <Page title={s.title} back={s.mode === 'review' ? '/' : itemById.has(s.ids[0]) ? `/${itemById.get(s.ids[0])!.test}` : '/theory'}>
        <section className="card text-center py-8">
          <p className="text-4xl font-extrabold tabular-nums">{s.correct}<span className="text-sub text-2xl"> / {s.done}</span></p>
          <p className="text-sub mt-1">정답률 {p}%</p>
          <p className="mt-4 font-semibold">{remain ? `오늘 복습할 항목이 ${remain}개 남았어요.` : '오늘 복습할 항목은 모두 끝냈어요.'}</p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {s.mode === 'practice' && wrongIds.length > 0 && <button className="btn btn-main" onClick={() => startDrill('practice', '틀린 문제 다시 풀기', wrongIds)}>틀린 {wrongIds.length}개 다시 풀기</button>}
            {remain > 0 && <button className="btn" onClick={startReview}>복습하기</button>}
            <button className="btn" onClick={() => go('/')}>홈으로</button>
          </div>
        </section>
      </Page>
    )
  }
  return (
    <Page title={s.title} back={home} actions={<span className="tabular-nums font-semibold text-sub">{pos + 1} / {s.ids.length}</span>}>
      <Lane value={((pos + (result ? 1 : 0)) / s.ids.length) * 100} label="진행" />
      <div className="card">
        {q ? <QuestionView key={q.id + pos} q={q} head={`공단 ${q.no}번`} chosen={chosen} onChoose={choose} reveal={!!result} />
          : item ? <ItemQuiz key={item.id + pos} item={item} chosen={chosen} onChoose={choose} reveal={!!result} />
            : <p className="text-sub">지금 문제은행에 없는 문항이에요. 다음으로 넘어가 주세요.</p>}
      </div>
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-4 z-10">
        {result ? (
          <div className={`rounded-xl border-2 bg-card p-3 flex items-center gap-3 shadow-lg ${result.right ? 'border-green' : 'border-red'}`} role="status">
            <div className="flex-1 min-w-0"><p className={`font-extrabold ${result.right ? 'text-green' : 'text-red'}`}>{result.right ? '맞았어요' : '틀렸어요'}</p>{result.note && <p className="text-sm text-sub">{result.note}</p>}</div>
            <button className="btn btn-main" onClick={next} autoFocus>{pos + 1 >= s.ids.length ? '끝내기' : '다음'}<ArrowRight size={18} /></button>
          </div>
        ) : q && q.answer.length > 1 ? (
          <button className="btn btn-main w-full shadow-lg disabled:opacity-100 disabled:bg-sunk disabled:text-sub disabled:border-line" disabled={chosen.length !== q.answer.length} onClick={() => grade(chosen)}>
            {chosen.length === q.answer.length ? '채점하기' : `${q.answer.length - chosen.length}개 더 골라 주세요`}
          </button>
        ) : !q && !item ? <button className="btn btn-main w-full" onClick={next}>다음</button> : null}
      </div>
    </Page>
  )
}
