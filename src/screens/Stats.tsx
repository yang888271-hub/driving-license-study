import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db } from '../lib/db'
import { LICENSE, SUBJECTS, TYPE_LABEL, TYPES } from '../lib/exam'
import { pct, predictScore, theoryStats, type Rate } from '../lib/stats'
import { ymd } from '../lib/date'
import { Bar, Empty, Page } from '../ui/kit'
import { useData } from '../ui/data'
import { startDrill } from './Drill'

const Rows = ({ rows }: { rows: { label: string; r: Rate }[] }) => (
  <ul className="space-y-2.5">{rows.map(({ label, r }) => (
    <li key={label}><div className="flex justify-between text-sm mb-1"><span>{label}</span><span className="tabular-nums text-sub">{r.total ? <>{r.right}/{r.total} · <b className="text-ink">{pct(r)}%</b></> : '아직 없음'}</span></div><Bar value={pct(r)} /></li>
  ))}</ul>
)

export default function Stats() {
  const { byId, bank, settings } = useData()
  const attempts = useLiveQuery(() => db.attempts.orderBy('finishedAt').toArray())
  const st = useMemo(() => theoryStats(attempts ?? [], byId), [attempts, byId])
  if (!attempts) return null
  const pass = LICENSE[settings.licenseType].pass
  const mocks = attempts.filter(a => a.mode === 'mock').slice(-20).map((a, i) => ({ i: i + 1, id: a.id, score: a.score!, date: ymd(new Date(a.finishedAt)), passed: a.passed }))
  const total = bank.filter(q => q.group === 'common').length
  const predicted = predictScore(st.byType, settings)
  if (!st.seen.size) return <Page title="학과 통계" back="/theory"><Empty title="아직 푼 문항이 없어요">모의고사나 연습을 하면 통계가 생겨요.</Empty></Page>
  return (
    <Page title="학과 통계" back="/theory">
      <section className="grid grid-cols-2 gap-3">
        <div className="card"><p className="text-sm text-sub">푼 문항</p><p className="text-2xl font-extrabold tabular-nums">{Math.round((st.solved / total) * 100)}%</p><p className="text-sm text-sub tabular-nums">{total.toLocaleString()}개 중 {st.solved}개</p></div>
        <div className="card"><p className="text-sm text-sub">예상 점수</p><p className="text-2xl font-extrabold tabular-nums">{predicted ?? '–'}{predicted != null && '점'}</p><p className="text-sm text-sub">{predicted == null ? '유형마다 5문항 이상 풀면 보여요' : `합격선 ${pass}점 · 유형별 정답률로 계산`}</p></div>
      </section>
      <section className="card">
        <h2 className="h2 mb-3">모의고사 점수 추이</h2>
        {mocks.length === 0 ? <p className="text-sub">모의고사를 풀면 점수 그래프가 나와요.</p> : (
          <>
            <div className="h-56 -ml-3" role="img" aria-label={`최근 모의고사 점수: ${mocks.map(m => m.score).join(', ')}점. 합격선 ${pass}점`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mocks} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--c-line)" />
                  <XAxis dataKey="i" tickLine={false} axisLine={{ stroke: 'var(--c-line)' }} tick={{ fill: 'var(--c-sub)', fontSize: 12 }} tickFormatter={v => `${v}회`} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} width={40} tickLine={false} axisLine={false} tick={{ fill: 'var(--c-sub)', fontSize: 12 }} />
                  <ReferenceLine y={pass} stroke="var(--c-sub)" strokeDasharray="6 4" label={{ value: `합격선 ${pass}`, position: 'insideBottomRight', fill: 'var(--c-sub)', fontSize: 12 }} />
                  <Tooltip cursor={{ stroke: 'var(--c-sub)' }} content={({ active, payload }) => active && payload?.length ? (
                    <div className="card py-2 px-3 text-sm"><p className="font-bold tabular-nums">{payload[0].payload.score}점 {payload[0].payload.passed ? '합격' : '불합격'}</p><p className="text-sub">{payload[0].payload.date}</p></div>) : null} />
                  <Line dataKey="score" stroke="var(--c-blue)" strokeWidth={2} dot={{ r: 4, fill: 'var(--c-blue)', stroke: 'var(--c-card)', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-2"><summary className="text-sm text-sub font-semibold min-h-8">표로 보기</summary>
              <table className="w-full text-sm tabular-nums"><tbody>{[...mocks].reverse().map(m => <tr key={m.id} className="border-t border-line"><td className="py-1.5"><a className="underline text-blue" href={`#/theory/result/${m.id}`}>{m.date}</a></td><td className="text-right font-bold">{m.score}점</td><td className="text-right w-20">{m.passed ? '합격' : '불합격'}</td></tr>)}</tbody></table>
            </details>
          </>
        )}
      </section>
      <section className="card grid sm:grid-cols-2 gap-6">
        <div><h2 className="font-bold mb-2">과목영역별 정답률</h2><Rows rows={SUBJECTS.map(s => ({ label: s, r: st.bySubject[s] }))} /></div>
        <div><h2 className="font-bold mb-2">유형별 정답률</h2><Rows rows={TYPES.map(t => ({ label: TYPE_LABEL[t], r: st.byType[t] }))} /></div>
      </section>
      {st.mostWrong.length > 0 && (
        <section className="card">
          <h2 className="h2">가장 많이 틀린 문항</h2>
          <ol className="divide-y divide-line mt-1">{st.mostWrong.map(({ q, wrong, total }) => <li key={q.id} className="py-2.5 flex gap-3"><span className="flex-1 line-clamp-2">{q.no}. {q.text}</span><span className="text-sm text-red font-semibold shrink-0 tabular-nums">{total}번 중 {wrong}번</span></li>)}</ol>
          <button className="btn w-full mt-2" onClick={() => startDrill('practice', '가장 많이 틀린 문항', st.mostWrong.map(x => x.q.id))}>모아서 다시 풀기</button>
        </section>
      )}
    </Page>
  )
}
