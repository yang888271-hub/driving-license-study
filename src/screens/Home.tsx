import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Car, Check, Flame, NotebookPen, Route, Sparkles, Timer, WifiOff } from 'lucide-react'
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
    attempts: await db.attempts.toArray(),
    cards: await db.cards.toArray(),
    logs: (await db.logs.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    mock: await getKv<MockSession>('mock'),
  }))
  const st = useMemo(() => theoryStats(d?.attempts ?? [], byId), [d, byId])
  if (!d) return null
  const due = d.cards.filter(c => isDue(c, today)).length
  const mocks = d.attempts.filter(a => a.mode === 'mock').sort((a, b) => b.finishedAt - a.finishedAt).slice(0, GOAL)
  const recent = (t: 'skill' | 'road') => d.logs.filter(l => l.test === t && l.source !== 'sim').slice(0, GOAL)
  const passes = { theory: mocks.filter(a => a.passed).length, skill: 0, road: 0 }
  for (const t of ['skill', 'road'] as const) passes[t] = recent(t).filter(l => !l.disqualified && l.score >= criteria[t].meta.passScore).length
  const stages = ([['theory', '학과'], ['skill', '기능'], ['road', '도로주행']] as const).map(([k, name]) => ({
    k,
    name,
    done: s.examPassed[k],
    v: s.examPassed[k] ? 100 : (passes[k] / GOAL) * 100,
  }))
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
    if (current.k === 'skill') return recent('skill').length ? { text: '기능 연습 후 자가채점을 남겨요', to: () => go('/skill/log') } : { text: '기능시험 3D 시뮬레이션이나 코스를 익혀요', to: () => go('/sim?test=skill') }
    return recent('road').length ? { text: '주행 연습 기록을 남겨요', to: () => go('/road/log') } : { text: '도로주행 3D 시뮬레이션과 실격 항목을 점검해요', to: () => go('/sim?test=road') }
  })()

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 space-y-4">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#192330] via-[#223042] to-[#131b26] text-white p-5 sm:p-6 shadow-lg border border-white/10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-full bg-white/12 px-2.5 py-0.5 text-xs font-semibold text-white/85">
              {lic.label}
            </span>
            <h1 className="text-2xl sm:text-[1.65rem] font-extrabold mt-2 tracking-tight">
              {current ? (date ? `${current.name}시험 ${dday(date, today)}` : `${current.name}시험 준비 중`) : '면허 취득 완료'}
            </h1>
            {current && (
              date ? (
                <p className="text-white/70 text-sm mt-0.5">
                  {shortDate(date)}{diffDays(today, date) < 0 && ' · 지난 날짜예요. 설정에서 바꿔 주세요'}
                </p>
              ) : (
                <a href="#/settings" className="inline-block text-lane text-sm font-semibold mt-1 underline underline-offset-4 hover:opacity-85">
                  시험 예정일 정하기
                </a>
              )
            )}
          </div>
          {run > 0 && (
            <p className="flex items-center gap-1 rounded-full bg-amber-400/18 border border-amber-300/25 px-3 py-1 text-lane font-bold text-xs shrink-0">
              <Flame size={14} />{run}일 연속
            </p>
          )}
        </div>
        <ol className="grid grid-cols-3 gap-2.5 mt-6">
          {stages.map(x => (
            <li key={x.k}>
              <a
                href={`#/${x.k}`}
                className={`block rounded-2xl p-2.5 transition ${x === current ? 'bg-white/10 ring-1 ring-lane/45' : 'bg-white/5 hover:bg-white/10'}`}
              >
                <Lane dark value={x.v} label={`${x.name} 진도`} />
                <span className={`mt-2 flex items-center gap-1 font-bold text-sm ${x === current ? 'text-lane' : 'text-white/95'}`}>
                  {x.name}{x.done && <Check size={14} strokeWidth={3} />}
                </span>
                <span className="text-[11px] text-white/65 tabular-nums">{x.done ? '합격 완료' : `합격 ${passes[x.k]}/${GOAL}회`}</span>
              </a>
            </li>
          ))}
        </ol>
      </section>

      <button className="card-click w-full text-left flex items-center gap-3.5" onClick={next.to}>
        <span className="size-11 rounded-2xl bg-blue-soft text-blue grid place-items-center shrink-0">
          <Sparkles size={20} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="text-xs font-bold text-blue block">추천 다음 할 일</span>
          <span className="block font-bold text-[0.98rem] mt-0.5">{next.text}</span>
        </span>
        <ArrowRight size={18} className="text-sub shrink-0" />
      </button>

      <div className="grid grid-cols-2 gap-3">
        <button className="card-click text-left flex flex-col justify-between min-h-30" onClick={() => (due ? startReview() : go('/review'))}>
          <span className="size-9 rounded-xl bg-blue-soft text-blue grid place-items-center"><NotebookPen size={18} /></span>
          <div className="mt-3">
            <span className="block text-sub text-xs font-semibold">오늘 복습</span>
            <span className="text-2xl font-extrabold tabular-nums">{due}<span className="text-sm font-bold text-sub ml-0.5">개</span></span>
          </div>
        </button>
        <button className="card-click text-left flex flex-col justify-between min-h-30" onClick={() => go(d.mock ? '/theory/exam' : '/theory/mock')}>
          <span className="size-9 rounded-xl bg-blue-soft text-blue grid place-items-center"><Timer size={18} /></span>
          <div className="mt-3">
            <span className="block text-sub text-xs font-semibold">학과 모의고사</span>
            <span className="text-lg font-extrabold leading-tight block mt-0.5">{d.mock ? '이어서 풀기' : '실전 모의고사'}</span>
          </div>
        </button>
        <button className="card-click text-left flex flex-col justify-between min-h-28" onClick={() => go('/sim?test=skill')}>
          <span className="size-9 rounded-xl bg-green-soft text-green grid place-items-center"><Route size={18} /></span>
          <div className="mt-2.5">
            <span className="block text-sub text-xs font-semibold">3D 시뮬레이션</span>
            <span className="text-base font-extrabold block mt-0.5">장내기능 1~3코스</span>
          </div>
        </button>
        <button className="card-click text-left flex flex-col justify-between min-h-28" onClick={() => go('/sim?test=road')}>
          <span className="size-9 rounded-xl bg-amber-soft text-amber grid place-items-center"><Car size={18} /></span>
          <div className="mt-2.5">
            <span className="block text-sub text-xs font-semibold">3D 시뮬레이션</span>
            <span className="text-base font-extrabold block mt-0.5">도로주행 A~D 노선</span>
          </div>
        </button>
      </div>

      <section className="card">
        <div className="flex items-center justify-between">
          <h2 className="h2">최근 모의고사</h2>
          <a href="#/theory/stats" className="text-xs font-bold text-blue hover:underline">전체 통계</a>
        </div>
        {mocks.length ? (
          <ul className="grid grid-cols-3 gap-2 mt-3.5">
            {mocks.map(a => (
              <li key={a.id}>
                <a className="flex flex-col items-center gap-1.5 rounded-2xl p-2.5 hover:bg-sunk transition" href={`#/theory/result/${a.id}`}>
                  <ScoreSign score={a.score!} passed={!!a.passed} />
                  <span className="text-xs text-sub font-medium tabular-nums">{shortDate(ymd(new Date(a.finishedAt)))}</span>
                  <span className={`chip ${a.passed ? 'bg-blue-soft text-blue' : 'bg-red-soft text-red'}`}>{a.passed ? '합격' : '불합격'}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sub text-sm mt-2">아직 푼 모의고사가 없어요. 합격선은 <b className="text-ink">{lic.pass}점</b>이에요.</p>
        )}
      </section>

      <div className="text-center space-y-1 pt-1">
        <p className="text-xs font-medium text-sub tabular-nums">오늘 {todayN}문항 풀이 · 문제은행 1,000문항 중 {st.solved}개 완료</p>
        {off.state !== 'off' && (
          <p className="inline-flex items-center gap-1 text-xs text-sub tabular-nums">
            <WifiOff size={12} />
            {off.state === 'ready'
              ? '오프라인 준비 완료 · 인터넷 없이도 학습할 수 있어요'
              : off.state === 'paused'
                ? `그림 ${off.done}/${off.total}개 저장됨 · 연결되면 이어서 받아요`
                : `오프라인용 그림 저장 중 ${off.done}/${off.total}`}
          </p>
        )}
      </div>
    </div>
  )
}
