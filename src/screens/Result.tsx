import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { AnswerRecord } from '../lib/types'
import { db } from '../lib/db'
import { SUBJECTS, TYPE_LABEL, TYPES } from '../lib/exam'
import { clock } from '../lib/date'
import { Bar, Empty, Page, Pick, ScoreSign } from '../ui/kit'
import { useData } from '../ui/data'
import { QuestionView } from '../ui/QuestionView'
import { startDrill } from './Drill'

export default function Result({ id }: { id: number }) {
  const { byId } = useData()
  const a = useLiveQuery(async () => (await db.attempts.get(id)) ?? null, [id])
  const [view, setView] = useState<'wrong' | 'all'>('wrong')
  if (a === undefined) return null
  if (!a || a.mode !== 'mock') return <Page title="결과" back="/theory"><Empty title="이 기록을 찾을 수 없어요" /></Page>
  const wrong = a.answers.filter(x => !x.correct)
  const group = (label: string, f: (r: AnswerRecord) => boolean) => {
    const xs = a.answers.filter(f); const r = xs.filter(x => x.correct).length
    return { label, n: xs.length, r, p: xs.length ? Math.round((r / xs.length) * 100) : 0 }
  }
  const blocks = [
    { title: '과목영역별', rows: SUBJECTS.map(s => group(s, r => byId.get(r.questionId)?.subject === s)) },
    { title: '유형별', rows: TYPES.map(t => group(TYPE_LABEL[t], r => byId.get(r.questionId)?.type === t)) },
  ]
  const line = a.passLine ?? 70
  const list = view === 'wrong' ? wrong : a.answers
  return (
    <Page title="모의고사 결과" back="/theory">
      <section className="card flex items-center gap-5">
        <ScoreSign score={a.score!} passed={!!a.passed} size="lg" />
        <div>
          <p className={`text-2xl font-extrabold ${a.passed ? 'text-blue' : 'text-red'}`}>{a.passed ? '합격' : '불합격'}</p>
          <p className="text-sub">{a.passed ? `합격선보다 ${Math.round((a.score! - line) * 10) / 10}점 높아요.` : `합격선 ${line}점까지 ${Math.round((line - a.score!) * 10) / 10}점 남았어요.`}</p>
          <p className="text-sub text-sm mt-1 tabular-nums">{a.answers.length}문항 중 {a.answers.length - wrong.length}개 정답 · {clock(a.finishedAt - a.startedAt)} 걸림</p>
        </div>
      </section>
      {wrong.length > 0 && (
        <div>
          <button className="btn btn-main w-full" onClick={() => startDrill('practice', '틀린 문제 다시 풀기', wrong.map(x => x.questionId))}>틀린 문제 {wrong.length}개 다시 풀기</button>
          <p className="text-sm text-sub mt-1.5">틀린 문항은 오답노트에 담았어요. 내일부터 복습 목록에 나와요.</p>
        </div>
      )}
      <section className="card grid sm:grid-cols-2 gap-6">
        {blocks.map(b => (
          <div key={b.title}>
            <h2 className="font-bold text-sm text-sub mb-2.5">{b.title} 정답률</h2>
            <ul className="space-y-2.5">{b.rows.filter(r => r.n).map(r => (
              <li key={r.label}><div className="flex justify-between text-sm mb-1"><span>{r.label}</span><span className="tabular-nums text-sub">{r.r}/{r.n} · <b className="text-ink">{r.p}%</b></span></div><Bar value={r.p} tone={r.p >= 80 ? 'green' : r.p < 60 ? 'red' : 'blue'} /></li>
            ))}</ul>
          </div>
        ))}
      </section>
      <Pick label="문항 보기" value={view} onChange={setView} options={[{ v: 'wrong', label: '틀린 문항', sub: String(wrong.length) }, { v: 'all', label: '전체', sub: String(a.answers.length) }]} />
      {list.length === 0 && <Empty title="모두 맞혔어요" />}
      {list.map(r => {
        const q = byId.get(r.questionId); if (!q) return null
        return (
          <details key={r.questionId} className="card p-0 group overflow-hidden">
            <summary className="flex gap-2.5 p-4 list-none hover:bg-sunk/60 transition-colors">
              <span className={`chip shrink-0 tabular-nums ${r.correct ? 'bg-green-soft text-green' : 'bg-red-soft text-red'}`}>{a.answers.indexOf(r) + 1}. {r.correct ? '정답' : r.chosen.length ? '오답' : '안 풂'}</span>
              <span className="group-open:hidden line-clamp-2 text-[0.95rem]">{q.text}</span>
            </summary>
            <div className="px-4 pb-4 pt-1 border-t border-line/60"><QuestionView q={q} head={`공단 ${q.no}번`} chosen={r.chosen} reveal /></div>
          </details>
        )
      })}
    </Page>
  )
}
