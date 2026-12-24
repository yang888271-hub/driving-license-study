import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Flag, Grid3x3, X } from 'lucide-react'
import type { AnswerRecord, MockSession } from '../lib/types'
import { addWrong, db, delKv, getKv, setKv } from '../lib/db'
import { gradeMock, isCorrect, LICENSE, pickEven, pickReal, TYPE_LABEL, TYPES } from '../lib/exam'
import { clock } from '../lib/date'
import { Modal, Page, Pick, Lane } from '../ui/kit'
import { useData } from '../ui/data'
import { go } from '../ui/router'
import { QuestionView, toggleChoice } from '../ui/QuestionView'

export function MockSetup() {
  const { bank, settings } = useData()
  const [mode, setMode] = useState<'real' | 'even'>('real')
  const [count, setCount] = useState(40)
  const [mins, setMins] = useState(40)
  const old = useLiveQuery(() => getKv<MockSession>('mock'))
  const lic = LICENSE[settings.licenseType]
  const realN = TYPES.reduce((s, t) => s + settings.pointsPerType[t].count, 0)
  const start = async () => {
    const paper = mode === 'real' ? pickReal(bank, settings) : pickEven(bank, count, settings.includeVideo)
    const now = Date.now(), m = mode === 'real' ? 40 : mins
    await setKv('mock', { ...paper, chosen: {}, flagged: [], idx: 0, startedAt: now, deadline: now + m * 60000, title: mode === 'real' ? '실전 모의고사' : `모의고사 ${paper.ids.length}문항` } satisfies MockSession)
    go('/theory/exam')
  }
  return (
    <Page title="모의고사" back="/theory">
      {old && <div className="rounded-xl bg-amber-soft text-amber p-4"><p className="font-semibold">풀던 모의고사가 있어요. 새로 시작하면 그 답안은 사라져요.</p>
        <button className="btn mt-2" onClick={() => go('/theory/exam')}>이어서 풀기</button></div>}
      <div className="card space-y-5">
        <Pick label="출제 방식" value={mode} onChange={setMode} options={[{ v: 'real', label: '실전 구성' }, { v: 'even', label: '직접 정하기' }]} />
        {mode === 'real' ? (
          <div>
            <p className="text-[0.9375rem]">실제 시험과 같은 유형 비율과 배점으로 {realN}문항을 40분 동안 풀어요.</p>
            <table className="w-full mt-3 text-sm tabular-nums">
              <thead className="text-sub"><tr><th className="text-left font-medium py-1">유형</th><th className="text-right font-medium">문항</th><th className="text-right font-medium">배점</th></tr></thead>
              <tbody>{TYPES.map(t => { const s = settings.pointsPerType[t]; return (
                <tr key={t} className="border-t border-line"><td className="py-1.5">{TYPE_LABEL[t]}{t === 'video' && !settings.includeVideo && <span className="text-sub"> → 문장형으로 대체</span>}</td><td className="text-right">{s.count}</td><td className="text-right">{s.points}점</td></tr>) })}</tbody>
            </table>
          </div>
        ) : (
          <>
            <Pick label="문항 수" value={count} onChange={setCount} options={[10, 20, 40, 60].map(v => ({ v, label: `${v}문항` }))} />
            <Pick label="시간 제한" value={mins} onChange={setMins} options={[10, 20, 40, 60].map(v => ({ v, label: `${v}분` }))} />
            <p className="text-sub text-sm">유형을 가리지 않고 뽑아요. 문항당 {Math.round(1000 / count) / 10}점이에요.</p>
          </>
        )}
        <p className="text-sm text-sub border-t border-line pt-3">{lic.label} 합격선은 <b className="text-ink">{lic.pass}점</b>이에요. 틀린 문항은 오답노트에 자동으로 담겨요.</p>
        <button className="btn btn-main w-full" onClick={start}>시작하기</button>
      </div>
    </Page>
  )
}

export function Exam() {
  const session = useLiveQuery(async () => (await getKv<MockSession>('mock')) ?? null)
  useEffect(() => { if (session === null) go('/theory/mock', true) }, [session === null])
  if (!session) return null
  return <ExamRun key={session.startedAt} initial={session} />
}

function ExamRun({ initial }: { initial: MockSession }) {
  const { byId, settings } = useData()
  const [s, setS] = useState(initial)
  const [left, setLeft] = useState(initial.deadline - Date.now())
  const [sheet, setSheet] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [leave, setLeave] = useState(false)
  useEffect(() => { document.title = `${initial.title} · 면허 한 번에` }, [])
  const latest = useRef(s); latest.current = s
  const done = useRef(false)
  const qs = useMemo(() => s.ids.map(id => byId.get(id)!).filter(Boolean), [s.ids, byId])
  const q = qs[s.idx]
  const update = (p: Partial<MockSession>) => { const n = { ...latest.current, ...p }; latest.current = n; setS(n); if (!done.current) void setKv('mock', n) }
  const move = (i: number) => { if (i >= 0 && i < qs.length) { update({ idx: i }); scrollTo(0, 0) } }

  const submit = async () => {
    if (done.current) return
    done.current = true
    const cur = latest.current, pass = LICENSE[settings.licenseType].pass
    const answers: AnswerRecord[] = cur.ids.map((id, i) => {
      const chosen = cur.chosen[id] ?? []
      return { questionId: id, chosen, correct: isCorrect(byId.get(id)!, chosen), points: cur.points[i] }
    })
    const score = gradeMock(answers)
    const id = await db.transaction('rw', db.attempts, db.cards, db.kv, async () => {
      const id = await db.attempts.add({ mode: 'mock', title: cur.title, startedAt: cur.startedAt, finishedAt: Math.min(Date.now(), cur.deadline), answers, score, passed: score >= pass, passLine: pass })
      await addWrong(answers.filter(a => !a.correct).map(a => a.questionId))
      await delKv('mock')
      return id
    })
    go(`/theory/result/${id}`, true)
  }
  useEffect(() => {
    const t = setInterval(() => {
      const l = latest.current.deadline - Date.now(); setLeft(l)
      if (l <= 0) { clearInterval(t); void submit() }
    }, 500)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const n = Number(e.key), cur = latest.current, cq = byId.get(cur.ids[cur.idx])!
      if (n >= 1 && n <= cq.choices.length) update({ chosen: { ...cur.chosen, [cq.id]: toggleChoice(cq, cur.chosen[cq.id] ?? [], n) } })
      else if (e.key === 'ArrowRight') move(cur.idx + 1)
      else if (e.key === 'ArrowLeft') move(cur.idx - 1)
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])

  const complete = (id: string) => (s.chosen[id]?.length ?? 0) === byId.get(id)!.answer.length
  const blank = s.ids.filter(id => !complete(id)).length
  const flagged = s.flagged.includes(q.id)
  const hurry = left < 5 * 60000
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24">
      <header className="sticky top-0 z-10 -mx-4 px-4 bg-page/90 backdrop-blur-md pb-2">
        <div className="flex items-center gap-2 min-h-14">
          <h1 className="sr-only">{s.title}</h1>
          <button className="btn-icon -ml-2.5" aria-label="나가기" onClick={() => setLeave(true)}><X size={20} /></button>
          <span role="timer" aria-label="남은 시간" className={`font-extrabold text-lg tabular-nums px-2.5 py-1 rounded-lg ${hurry ? 'bg-red-soft text-red' : 'bg-card border border-line'}`}>{clock(left)}</span>
          <button className="btn ml-auto min-h-10 px-3 text-sm" onClick={() => setSheet(true)}><Grid3x3 size={16} /><span className="tabular-nums">{s.ids.length - blank}/{s.ids.length}</span></button>
          <button className="btn btn-main min-h-10 px-3.5 text-sm" onClick={() => setConfirm(true)}>제출</button>
        </div>
        <Lane value={((s.ids.length - blank) / s.ids.length) * 100} label="응시 진행률" />
      </header>
      <div className="card mt-2">
        <QuestionView key={q.id} q={q} head={`${s.idx + 1}.`} chosen={s.chosen[q.id] ?? []} reveal={false}
          onChoose={n => update({ chosen: { ...s.chosen, [q.id]: toggleChoice(q, s.chosen[q.id] ?? [], n) } })} />
      </div>
      <div className="fixed inset-x-0 bottom-0 bg-card/94 backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom)] z-10">
        <div className="mx-auto max-w-2xl px-4 py-2.5 flex gap-2">
          <button className="btn flex-1" disabled={s.idx === 0} onClick={() => move(s.idx - 1)}><ChevronLeft size={18} />이전</button>
          <button className={`btn ${flagged ? 'bg-amber-soft text-amber' : ''}`} aria-pressed={flagged}
            onClick={() => update({ flagged: flagged ? s.flagged.filter(x => x !== q.id) : [...s.flagged, q.id] })}><Flag size={16} />다시 보기</button>
          {s.idx < qs.length - 1
            ? <button className="btn btn-main flex-1" onClick={() => move(s.idx + 1)}>다음<ChevronRight size={18} /></button>
            : <button className="btn btn-main flex-1" onClick={() => setConfirm(true)}>제출하기</button>}
        </div>
      </div>
      <Modal open={sheet} onClose={() => setSheet(false)} title="문항 번호판">
        <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
          {s.ids.map((id, i) => (
            <button key={id} onClick={() => { move(i); setSheet(false) }} aria-current={i === s.idx}
              aria-label={`${i + 1}번 ${complete(id) ? '답함' : '안 풂'}${s.flagged.includes(id) ? ', 다시 보기' : ''}`}
              className={`relative h-11 rounded-lg border-2 font-bold tabular-nums ${complete(id) ? 'bg-blue text-on-blue border-blue' : 'bg-card border-line'} ${i === s.idx ? 'outline-3 outline-offset-1 outline-lane' : ''}`}>
              {i + 1}{s.flagged.includes(id) && <Flag size={11} fill="currentColor" className="absolute right-1 top-1" />}
            </button>
          ))}
        </div>
        <p className="text-sm text-sub mt-3">파란 칸은 답을 고른 문항이에요. 정답이 2개인 문항은 둘 다 골라야 채워져요.</p>
      </Modal>
      <Modal open={leave} onClose={() => setLeave(false)} title="시험에서 나갈까요?">
        <p className="text-sub">답안은 저장돼서 나중에 이어서 풀 수 있어요. 실제 시험처럼 남은 시간은 계속 흘러가요.</p>
        <div className="flex gap-2 mt-4"><button className="btn flex-1" onClick={() => go('/theory')}>나가기</button><button className="btn btn-main flex-1" onClick={() => setLeave(false)}>계속 풀기</button></div>
      </Modal>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="답안을 제출할까요?">
        <p className={blank ? 'text-red font-semibold' : 'text-sub'}>{blank ? `아직 다 고르지 않은 문항이 ${blank}개 있어요.` : '모든 문항에 답했어요.'}</p>
        {s.flagged.length > 0 && <p className="text-sub">다시 보기로 표시한 문항이 {s.flagged.length}개 있어요.</p>}
        <div className="flex gap-2 mt-4">
          <button className="btn flex-1" onClick={() => {
            setConfirm(false)
            const i = s.ids.findIndex(id => !complete(id) || s.flagged.includes(id)); if (i >= 0) move(i)
          }}>{blank || s.flagged.length ? '남은 문항 보기' : '더 살펴보기'}</button>
          <button className="btn btn-main flex-1" onClick={submit}>제출하기</button>
        </div>
      </Modal>
    </div>
  )
}
