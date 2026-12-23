import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, Flame, NotebookPen, Timer } from 'lucide-react'
import type { MockSession } from '../lib/types'
import { db, getKv } from '../lib/db'
import { isDue } from '../lib/leitner'
import { LICENSE, SUBJECTS } from '../lib/exam'
import { pct, streak, theoryStats } from '../lib/stats'
import { addDays, dday, diffDays, shortDate, ymd } from '../lib/date'
import { Lane, ScoreSign } from '../ui/kit'
import { useData } from '../ui/data'
import { useOffline } from '../lib/offline'
import { go } from '../ui/router'
import { startReview } from './Drill'

const GOAL = 3
export default function Home() {
  const { byId, settings: s, criteria, today } = useData()
  const off = useOffline()
  const d = useLiveQuery(async () => ({
    attempts: await db.attempts.toArray(), cards: await db.cards.toArray(),
    logs: (await db.logs.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), mock: await getKv<MockSession>('mock'),
  }))
  const st = useMemo(() => theoryStats(d?.attempts ?? [], byId), [d, byId])
  if (!d) return null
  const due = d.cards.filter(c => isDue(c, today)).length
  const mocks = d.attempts.filter(a => a.mode === 'mock').sort((a, b) => b.finishedAt - a.finishedAt).slice(0, GOAL)
  const recent = (t: 'skill' | 'road') => d.logs.filter(l => l.test === t && l.source!=='sim').slice(0, GOAL)
  const passes = { theory: mocks.filter(a => a.passed).length, skill: 0, road: 0 }
  for (const t of ['skill', 'road'] as const) passes[t] = recent(t).filter(l => !l.disqualified && l.score >= criteria[t].meta.passScore).length
  const stages = ([['theory', '학과'], ['skill', '기능'], ['road', '도로주행']] as const).map(([k, name]) => ({ k, name, done: s.examPassed[k], v: s.examPassed[k] ? 100 : (passes[k] / GOAL) * 100 }))
  const current = stages.find(x => !x.done)
  const date = current && s.examDates[current.k]
  const run = streak(st.days, today, x => addDays(x, -1))
  const todayN = st.days.get(today) ?? 0
  const weak = SUBJECTS.map(x => ({ x, r: st.bySubject[x] })).filter(x => x.r.total >= 5).sort((a, b) => pct(a.r) - pct(b.r))[0]
  const lic = LICENSE[s.licenseType]

  const next: { text: string; to: () => void } = (() => {
    if (!current) return { text: '모든 시험에 합격했어요. 안전운전하세요!', to: () => go('/road/cards') }
    if (d.mock) return { text: '풀던 모의고사를 마저 끝내요', to: () => go('/theory/exam') }
    if (due) return { text: `오늘 복습할 ${due}개를 먼저 풀어요`, to: startReview }
    if (current.k === 'theory') {
      if (!mocks.length) return { text: '첫 모의고사로 지금 실력을 확인해요', to: () => go('/theory/mock') }
      if (weak && pct(weak.r) < 80) return { text: `정답률이 낮은 ${weak.x} 문항을 연습해요 (${pct(weak.r)}%)`, to: () => go(`/theory/practice?subject=${encodeURIComponent(weak.x)}`) }
      return passes.theory < GOAL ? { text: `모의고사 ${GOAL - passes.theory}번 더 합격하면 목표 달성이에요`, to: () => go('/theory/mock') } : { text: '안 푼 문제로 빈틈을 채워요', to: () => go('/theory/practice') }
    }
    if (current.k === 'skill') return recent('skill').length ? { text: '기능 연습 후 자가채점을 남겨요', to: () => go('/skill/log') } : { text: '기능시험 코스 순서를 익혀요', to: () => go('/skill/course') }
    return recent('road').length ? { text: '주행 연습 기록을 남겨요', to: () => go('/road/log') } : { text: '도로주행 실격·10점 항목부터 외워요', to: () => go('/road/cards') }
  })()

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-8 pt-4 space-y-4">
      <section className="rounded-2xl bg-asphalt text-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-white/70 text-sm">{lic.label}</p>
            <h1 className="text-2xl font-extrabold">{current ? (date ? `${current.name}시험 ${dday(date, today)}` : `${current.name}시험 준비 중`) : '면허 취득 완료'}</h1>
            {current && (date ? <p className="text-white/70 text-sm">{shortDate(date)}{diffDays(today, date) < 0 && ' · 지난 날짜예요. 설정에서 바꿔 주세요'}</p> : <a href="#/settings" className="text-lane text-sm underline underline-offset-4">시험일 정하기</a>)}
          </div>
          {run > 0 && <p className="flex items-center gap-1 text-lane font-bold text-sm shrink-0"><Flame size={16} />{run}일째</p>}
        </div>
        <ol className="grid grid-cols-3 gap-1.5 mt-6">{stages.map(x => (
          <li key={x.k}><a href={`#/${x.k}`} className="block">
            <Lane dark value={x.v} label={`${x.name} 진도`} />
            <span className={`mt-2 flex items-center gap-1 font-bold ${x === current ? 'text-lane' : 'text-white/90'}`}>{x.name}{x.done && <Check size={16} strokeWidth={3} />}</span>
            <span className="text-xs text-white/70">{x.done ? '합격' : `합격 ${passes[x.k]}/${GOAL}회`}</span></a></li>))}</ol>
      </section>
      <button className="card w-full text-left flex items-center gap-3" onClick={next.to}><span className="flex-1"><span className="text-sm text-sub">다음 할 일</span><span className="block font-bold">{next.text}</span></span><ArrowRight className="text-blue" /></button>
      <div className="grid grid-cols-2 gap-3">
        <button className="card text-left" onClick={() => (due ? startReview() : go('/review'))}><NotebookPen className="text-blue" /><span className="block text-sub text-sm mt-3">오늘 복습</span><span className="text-3xl font-extrabold tabular-nums">{due}<span className="text-base font-bold text-sub">개</span></span></button>
        <button className="card text-left" onClick={() => go(d.mock ? '/theory/exam' : '/theory/mock')}><Timer className="text-blue" /><span className="block text-sub text-sm mt-3">모의고사</span><span className="text-xl font-extrabold leading-9">{d.mock ? '이어서 풀기' : '시작하기'}</span></button>
      </div>
      <section className="card">
        <h2 className="h2">최근 모의고사</h2>
        {mocks.length ? <ul className="grid grid-cols-3 mt-3">{mocks.map(a => <li key={a.id}><a className="flex flex-col items-center gap-1.5" href={`#/theory/result/${a.id}`}><ScoreSign score={a.score!} passed={!!a.passed} /><span className="text-sm text-sub">{shortDate(ymd(new Date(a.finishedAt)))} {a.passed ? '합격' : '불합격'}</span></a></li>)}</ul>
          : <p className="text-sub mt-1">아직 푼 모의고사가 없어요. 합격선은 {lic.pass}점이에요.</p>}
      </section>
      <p className="text-center text-sm text-sub tabular-nums">오늘 {todayN}문항 · 문제은행 1,000개 중 {st.solved}개를 풀었어요</p>
      {off.state !== 'off' && <p className="text-center text-sm text-sub tabular-nums !mt-1">{
        off.state === 'ready' ? '인터넷 없이도 쓸 수 있어요'
          : off.state === 'paused' ? `그림 ${off.done}/${off.total}개 저장됨. 인터넷에 연결되면 이어서 받아요`
          : `오프라인용 그림 저장 중 ${off.done}/${off.total}. 끝날 때까지 앱을 열어 두세요`}</p>}
    </div>
  )
}
