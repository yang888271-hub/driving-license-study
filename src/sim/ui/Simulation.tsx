import { ExamCarPicker } from './ExamCarPicker'
import { examCar, lastExamCar, rememberExamCar } from '../core/examCar'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  BookOpen,
  CloudFog,
  CloudRain,
  Compass,
  Moon,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { db } from '../../lib/db'
import { LICENSE } from '../../lib/exam'
import { relatedTheoryQuestions } from '../../lib/linkTheory'
import { startDrill } from '../../screens/Drill'
import type { License, TestKind } from '../../lib/types'
import { useRoute, go } from '../../ui/router'
import { Page, ScoreSign } from '../../ui/kit'
import { useData } from '../../ui/data'
import { LoadError, Loading } from '../../ui/LoadError'
import { say } from '../audio/sound'
import { roadKinds } from '../judge/road'
import {
  roadTrack,
  MAP,
  type City,
  type Route,
  skillTrack,
  type Layout,
  type Config,
  type Track,
  type Weather,
} from '../core/track'
import type { Sample } from '../core/run'
import { analyzeRun } from '../core/analytics'
import { Connect } from './Connect'
import DevDrive from './DevDrive'
import { conditions, EXTRAS, WEATHER } from './Exam'

const WEATHER_ICON: Record<Weather, typeof Sun> = {
  clear: Sun,
  sunset: Sunset,
  rain: CloudRain,
  snow: Snowflake,
  fog: CloudFog,
  night: Moon,
}

function start(cfg: Config) {
  sessionStorage.setItem(
    'sim.start',
    JSON.stringify({ ...cfg, map: MAP, seed: crypto.getRandomValues(new Uint32Array(1))[0] }),
  )
  go('/sim/run')
}

function Ready({ tracks, test }: { tracks: Track[]; test: TestKind }) {
  const [route, setRoute] = useState(0)
  const track = tracks[route]
  const { settings } = useData()
  const [license, set] = useState<License>(() => lastExamCar(settings.licenseType))
  const [mode, choose] = useState<Config['mode']>('practice')
  const [section, pick] = useState(-1)
  const [help, assist] = useState(true)
  const [voice, speak] = useState(true)
  const [weather, forecast] = useState<Weather>('clear')
  const [extras, adjust] = useState({ wind: false, load: false, flat: false, dash: test === 'road' })
  const [inspection, check] = useState<string[]>([])
  const road = test === 'road'
  const activeExtras = EXTRAS.filter(([k]) => extras[k] && (road || k !== 'dash'))
  const courseLabel = road ? `${track.route?.name} 노선` : (track.data.name ?? `${route + 1}코스`)
  const modeLabel = { practice: '연습', exam: '실전', free: '자유 주행' }[mode]
  const launch = () =>
    start({
      test,
      license,
      mode,
      weather,
      ...extras,
      section,
      voice,
      help: mode !== 'free' || help,
      seed: 1,
      route,
      inspection: inspection.length,
    })

  return (
    <Page title={road ? '도로주행 시뮬레이션' : '기능시험 시뮬레이션'} back={'/' + test}>
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="h2">{road ? '가상 도시 노선' : '장내기능 시험장'}</h2>
            {road && <p className="text-xs text-sub mt-0.5">별표 25 기준에 맞춘 가상 노선이에요 (실제 시험장 노선 아님)</p>}
          </div>
          <span className="chip bg-blue-soft text-blue tabular-nums">{(track.length / 1000).toFixed(2)} km</span>
        </div>

        {tracks.length > 1 && (
          <div>
            <p className="eyebrow mb-2">{road ? '노선 선택' : '코스 배치'}</p>
            <div className="flex gap-2">
              {tracks.map((q, i) => (
                <button
                  key={i}
                  type="button"
                  className="pick flex-1"
                  aria-pressed={i === route}
                  onClick={() => {
                    setRoute(i)
                    pick(-1)
                  }}
                >
                  {road ? q.route?.name + ' 노선' : (q.data.name ?? i + 1 + '코스')}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="eyebrow mb-2">진행 모드</p>
          <div className="seg grid-cols-3" role="group" aria-label="진행 모드">
            {(['practice', 'exam', 'free'] as const).map((k, i) => (
              <button
                key={k}
                type="button"
                aria-pressed={mode === k}
                onClick={() => {
                  choose(k)
                  pick(-1)
                }}
              >
                {['연습', '실전', '자유 주행'][i]}
              </button>
            ))}
          </div>
          <p className="rounded-xl bg-sunk px-3.5 py-2.5 text-xs sm:text-sm text-sub mt-2.5">
            {mode === 'exam'
              ? '점수는 종료 후 공개해요. 실격 시 즉시 종료되며 일시정지는 1회만 허용해요.'
              : mode === 'practice'
                ? '실시간 코칭·감점 이유·예상 바퀴 경로를 보여 줘요. 실격하면 해당 구간을 다시 시작해요.'
                : '채점 없이 자유롭게 주행하며 시야와 조작감을 익혀요.'}
          </p>
        </div>

        {mode === 'free' && (
          <button type="button" className="pick w-full" aria-pressed={help} onClick={() => assist(!help)}>
            경로와 주행 안내 {help ? '켬' : '끔'}
          </button>
        )}

        {mode === 'practice' && (
          <label className="block">
            <span className="eyebrow block mb-1.5">연습 구간</span>
            <select
              aria-label="연습 구간"
              className="field"
              value={section}
              onChange={(e) => pick(+e.target.value)}
            >
              <option value="-1">전체 코스</option>
              {track.sections.map((q, i) => (
                <option key={q.label} value={i}>
                  {q.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      <section className="card">
        <ExamCarPicker
          value={license}
          onChange={(id) => {
            set(id)
            rememberExamCar(settings.licenseType, id)
          }}
        />
      </section>

      <section className="card space-y-4">
        <div>
          <p className="eyebrow mb-2">날씨와 시간대</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="group" aria-label="날씨">
            {(Object.keys(WEATHER) as Weather[]).map((k) => {
              const Icon = WEATHER_ICON[k]
              return (
                <button
                  key={k}
                  type="button"
                  className="pick flex-col py-2 min-h-14 gap-1 text-xs"
                  aria-pressed={weather === k}
                  onClick={() => forecast(k)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{WEATHER[k]}</span>
                </button>
              )
            })}
          </div>
          {weather !== 'clear' && (
            <p className="rounded-xl bg-sunk px-3.5 py-2.5 text-xs sm:text-sm text-sub mt-2.5">
              {
                {
                  sunset: '낮게 깔린 해가 눈부시고 그림자가 길어져요. 역광에서도 신호등과 보행자를 잘 살피세요.',
                  rain: '빗길은 정지거리가 길어지고 빨리 돌면 미끄러져요. 와이퍼를 켜고 간격을 넓히세요.',
                  snow: '눈길은 정지거리가 3배 가까이 늘어요. 제한속도의 절반으로 달리고, 도로주행의 빙판을 조심하세요.',
                  fog: '앞이 60~70 m 정도만 보여요. 하향등을 켜세요. 상향등은 안개에 되비쳐 더 안 보여요.',
                  night: '전조등을 켜야 앞이 보여요. 마주 오는 차가 있으면 하향등으로 낮추세요.',
                }[weather]
              }
            </p>
          )}
        </div>

        <details className="rounded-xl border border-line bg-sunk/55 px-3.5 py-2.5">
          <summary className="flex items-center gap-2 font-semibold text-sm min-h-8 list-none">
            <SlidersHorizontal size={15} className="text-blue shrink-0" />
            <span className="flex-1">
              운전 조건 더하기
              {activeExtras.length > 0 && (
                <span className="text-blue font-bold ml-1.5">
                  · {activeExtras.map(([, name]) => name).join(', ')}
                </span>
              )}
            </span>
          </summary>
          <div className="grid gap-2 mt-2.5">
            {EXTRAS.filter(([k]) => road || k !== 'dash').map(([k, name, about]) => (
              <button
                key={k}
                type="button"
                className="pick justify-start text-left flex-col items-start py-2.5"
                aria-pressed={extras[k]}
                onClick={() => adjust({ ...extras, [k]: !extras[k] })}
              >
                <span className="font-bold text-sm">
                  {name} · {extras[k] ? '켬' : '끔'}
                </span>
                <span className="block text-xs opacity-80 font-normal">{about}</span>
              </button>
            ))}
          </div>
        </details>

        {road && (
          <div className="pt-1 border-t border-line">
            <p className="eyebrow">탑승 전 주변 확인</p>
            <p className="text-xs text-sub mt-0.5 mb-2">미리 체크하거나 출발 직전 3D 화면에서 차 주변을 직접 둘러볼 수 있어요.</p>
            <div className="grid grid-cols-4 gap-2">
              {['앞', '뒤', '왼쪽', '오른쪽'].map((k) => (
                <button
                  type="button"
                  className="pick"
                  aria-pressed={inspection.includes(k)}
                  key={k}
                  onClick={() =>
                    check(inspection.includes(k) ? inspection.filter((x) => x !== k) : [...inspection, k])
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 items-center pt-1 border-t border-line">
          <button type="button" className="pick flex-1" aria-pressed={voice} onClick={() => speak(!voice)}>
            {voice ? <Volume2 size={16} /> : <VolumeX size={16} />}
            소리·음성 {voice ? '켬' : '끔'}
          </button>
          <button type="button" className="btn flex-1" onClick={() => say('출발 준비를 해 주세요')}>
            음성 확인
          </button>
        </div>
      </section>

      <details className="card py-0">
        <summary className="min-h-13 font-bold">
          <Compass size={17} className="text-blue shrink-0" />
          <span>코스 미리 보기</span>
        </summary>
        <div className="pb-4 space-y-2">
          <MapView track={track} frames={[]} events={[]} />
          <p className="text-xs sm:text-sm text-sub">
            {road
              ? '편도 2차로 · 제한속도 50 km/h · 어린이보호구역 30 km/h · 터널 구간 포함'
              : track.sections.map((s) => s.label).join(' → ')}
          </p>
        </div>
      </details>

      <Connect key={license} manual={LICENSE[license].manual} />

      <section className="card space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="h2">출발 전 조작 요약</h2>
          <a href="#/sim/dev" className="text-xs font-bold text-blue hover:underline">
            출발 연습장·거울 조정
          </a>
        </div>
        <p className="text-xs font-semibold text-blue">
          {LICENSE[license].label} · {examCar(license).name}
        </p>
        <div className="rounded-xl bg-sunk px-3.5 py-2.5 text-xs sm:text-sm space-y-1.5">
          <p className="font-semibold text-ink">
            {LICENSE[license].manual
              ? '출발: B 안전띠 → I 시동 → Space 밟고 1단 → P 해제 → Space 천천히 놓기'
              : '출발: B 안전띠 → I 시동 → S 밟고 ]로 D 선택 → P 해제'}
          </p>
          <p className="text-sub">제동은 S로 부드럽게, 돌발 정지는 Z로 끝까지 밟으세요. 모바일은 두 엄지 터치를 지원해요.</p>
        </div>
        <p className="text-xs text-red font-medium">감각은 실제 차와 달라요. 실제 운전 중에는 사용하지 마세요.</p>
      </section>

      <div className="sticky bottom-3 z-10 card bg-card/95 backdrop-blur-md float-bar py-3 px-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-blue truncate">
            {courseLabel} · {modeLabel} · {WEATHER[weather]}
          </p>
          <p className="text-xs text-sub truncate mt-0.5">
            {examCar(license).name} ({LICENSE[license].manual ? '수동' : '자동'})
          </p>
        </div>
        <button type="button" className="btn btn-main px-5 shrink-0" onClick={launch}>
          <Play size={16} fill="currentColor" />
          시작하기
        </button>
      </div>
    </Page>
  )
}

function MapView({
  track,
  frames,
  events,
}: {
  track: Track
  frames: Sample[]
  events: { x: number; y: number }[]
}) {
  const pts = Array.from({ length: Math.ceil(track.length / 2) + 1 }, (_, i) => track.at(i * 2))
  const x = pts.map((p) => p.x),
    y = pts.map((p) => p.y)
  const w = Math.max(...x) - Math.min(...x) + 40,
    h = Math.max(...y) - Math.min(...y) + 40
  const points = (p: { x: number; y: number }[]) => p.map((v) => v.x + ',' + v.y).join(' ')
  const startPt = pts[0],
    endPt = pts.at(-1)!,
    dot = Math.max(4, w / 70)
  return (
    <div>
      <svg
        className="w-full bg-sunk border border-line/70 rounded-xl"
        height="240"
        viewBox={[Math.min(...x) - 20, Math.min(...y) - 20, w, h].join(' ')}
      >
        <polyline points={points(pts)} stroke="#7c8a99" strokeLinecap="round" fill="none" strokeWidth={Math.max(7, w / 70)} />
        <polyline
          points={points(frames.map((f) => f.a))}
          stroke="#19bfa2"
          strokeLinecap="round"
          fill="none"
          strokeWidth={Math.max(2.6, w / 175)}
        />
        <circle cx={startPt.x} cy={startPt.y} r={dot * 0.9} fill="#18b875" stroke="#0d1b2a" strokeWidth={dot * 0.25} />
        <circle cx={endPt.x} cy={endPt.y} r={dot * 0.9} fill="#3b82f6" stroke="#0d1b2a" strokeWidth={dot * 0.25} />
        {events.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={dot} fill="#e03645" stroke="white" strokeWidth={dot * 0.25} />
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 text-xs text-sub mt-1.5 px-1">
        <span><b style={{ color: '#18b875' }}>●</b> 출발</span>
        <span><b style={{ color: '#3b82f6' }}>●</b> 종료</span>
        {frames.length > 0 && <span><b style={{ color: '#19bfa2' }}>━</b> 내 주행 경로</span>}
        {events.length > 0 && <span><b style={{ color: '#e03645' }}>●</b> 감점 위치 ({events.length})</span>}
      </div>
    </div>
  )
}

function Result({ id, skills, roads }: { id: number; skills: Track[]; roads: Track[] }) {
  const { criteria, itemById, bank } = useData()
  const log = useLiveQuery(async () => (await db.logs.get(id)) ?? null, [id])
  const run = useLiveQuery(
    async () => (log?.simId ? await db.simRuns.get(log.simId) : undefined),
    [log?.simId],
  )
  const [seek, setSeek] = useState<number | null>(null)
  if (!log?.summary)
    return (
      <Page title="결과" back="/">
        <p className="text-sub">{log === undefined ? '기록을 불러오는 중…' : '저장된 결과가 없어요.'}</p>
      </Page>
    )
  const { summary, score, disqualified, test } = log
  const { cfg, events } = summary
  const track = (test === 'road' ? roads : skills)[cfg.route ?? 0] ?? skills[0]
  const passed = score >= criteria[test].meta.passScore && !disqualified
  // 노선이 바뀌기 전의 주행은 지금 지도와 맞지 않는다.
  const old = test === 'road' && cfg.map !== MAP
  if (seek !== null && run && !old)
    return (
      <DevDrive
        session={{ cfg, track }}
        replay={{ frames: run.frames, seek, phase: summary.phase, events, close: () => setSeek(null) }}
      />
    )
  const report = !old && run?.frames.length ? analyzeRun(track, run.frames, events) : null
  const linkedTheory = events.length ? relatedTheoryQuestions(events.map((e) => e.itemId), itemById, bank, 10) : []
  const again = (section: number) => start({ ...cfg, mode: 'practice', section })
  const scoreTone = (n: number) => (n >= 85 ? 'text-green' : n < 65 ? 'text-red' : 'text-blue')
  return (
    <Page title="시뮬레이션 결과" back={'/' + test}>
      <section className="card grid gap-3.5 relative overflow-hidden">
        {cfg.mode === 'exam' && (
          <span
            aria-hidden="true"
            className={
              'absolute right-4 top-3 rotate-12 rounded-xl border-4 border-double px-3 py-1 text-lg font-extrabold opacity-55 ' +
              (passed ? 'text-blue' : 'text-red')
            }
          >
            {disqualified ? '실격' : passed ? '합격' : '불합격'}
          </span>
        )}
        <div className="flex gap-4 items-center">
          <ScoreSign score={score} passed={passed} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold">
              <span className={passed ? 'text-blue' : 'text-red'}>{disqualified ? '실격' : passed ? '합격' : '불합격'}</span>
              <span className="text-sub font-semibold text-base"> · {log.course}</span>
            </h2>
            <p className="text-sm text-sub mt-1">
              {LICENSE[cfg.license].label} · {examCar(cfg.license).name} · {conditions(cfg)} · {Math.floor(summary.duration)}초 {log.memo}
            </p>
          </div>
        </div>
        <p className="text-sub text-xs">
          {test === 'road'
            ? '실제 시험 노선이 아니에요'
            : '앱 기준 · 경사로 3초 정지, 가속 중 상향 변속, 직각주차 바퀴 기준'}
        </p>
        {!old && <MapView track={track} frames={run?.frames ?? []} events={events} />}
        {old ? (
          <p className="text-sm text-sub">노선이 바뀌기 전의 주행이라 지도와 다시 보기를 보여 줄 수 없어요. 점수와 감점 기록은 그대로예요.</p>
        ) : run ? (
          <button className="btn btn-main" onClick={() => setSeek(0)}>
            <Play size={16} fill="currentColor" />
            전체 다시 보기
          </button>
        ) : (
          <p className="text-xs text-sub">다시 보기는 이 기기에서 최근 20회만 보관합니다.</p>
        )}
      </section>

      {report && report.series.length > 1 && (
        <section className="card grid gap-3.5">
          <div className="flex flex-wrap justify-between items-baseline gap-1">
            <h2 className="h2">주행 습관 분석</h2>
            <span className="text-xs text-sub">그래프를 누르면 그 시점부터 다시 봅니다</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-sm">
            <div className="bg-sunk border border-line/70 rounded-xl p-3">
              <span className="text-sub text-xs font-semibold block">차로 중앙 유지</span>
              <b className={`text-xl font-extrabold tabular-nums ${scoreTone(report.laneScore)}`}>{report.laneScore}점</b>
              <span className="text-sub text-xs ml-1.5 tabular-nums">평균 ±{(report.avgOffset * 100).toFixed(0)}cm</span>
            </div>
            <div className="bg-sunk border border-line/70 rounded-xl p-3">
              <span className="text-sub text-xs font-semibold block">가감속·조향 부드러움</span>
              <b className={`text-xl font-extrabold tabular-nums ${scoreTone(report.smoothScore)}`}>{report.smoothScore}점</b>
            </div>
            <div className="bg-sunk border border-line/70 rounded-xl p-3">
              <span className="text-sub text-xs font-semibold block">엔진·접지 안정성</span>
              <b className={`text-xl font-extrabold tabular-nums ${scoreTone(report.engineScore)}`}>{report.engineScore}점</b>
            </div>
            <div className="bg-sunk border border-line/70 rounded-xl p-3">
              <span className="text-sub text-xs font-semibold block">평균 / 최고 속도</span>
              <b className="text-lg font-extrabold tabular-nums">
                {report.avgSpeed} / {report.maxSpeed} <span className="text-xs font-semibold text-sub">km/h</span>
              </b>
            </div>
          </div>
          <RunChart
            series={report.series}
            events={events}
            maxSpeed={Math.max(30, report.maxSpeed + 5)}
            onSeek={(t) => setSeek(Math.max(0, t))}
          />
          <ul className="rounded-xl bg-sunk px-3.5 py-2.5 grid gap-1 text-xs sm:text-sm text-sub">
            {report.feedback.map((line, idx) => (
              <li key={idx}>• {line}</li>
            ))}
          </ul>
        </section>
      )}

      {test === 'road' && (
        <section className="card space-y-1.5">
          <h2 className="h2">직접 확인하세요</h2>
          {criteria.road.items
            .filter((i) => roadKinds[i.id] === '제외')
            .map((i) => (
              <p key={i.id} className="text-sm">
                <b>{i.name}</b> <span className="text-sub">· {i.condition}</span>
              </p>
            ))}
          <p className="text-sub text-xs pt-1">추정 항목은 앱 기준입니다. 서행은 20 km/h 이하로 판단해요.</p>
        </section>
      )}

      {events.length === 0 ? (
        <div className="card text-center py-6">
          <p className="font-bold text-green">감점 없이 깔끔하게 완주했어요!</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <h2 className="h2 px-1">감점·실격 내역 ({events.length}건)</h2>
          {events.map((e, i) => {
            const it = itemById.get(e.itemId)
            if (!it) return <p key={i} className="card text-sm text-sub">이전 버전 채점 항목 · {e.itemId}</p>
            return (
              <section className="card grid gap-2.5" key={i}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`chip font-extrabold ${it.disqualify ? 'bg-red text-white' : 'bg-red-soft text-red'}`}>
                    {it.disqualify ? '실격' : '−' + it.penalty + '점'}
                  </span>
                  {roadKinds[it.id] === '추정' && <span className="chip bg-amber-soft text-amber">추정</span>}
                  <span className="chip">{track.sections[e.section]?.label}</span>
                  <span className="text-xs text-sub font-semibold tabular-nums ml-auto">
                    {e.t.toFixed(1)}초 · {e.s.toFixed(1)} m
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-[0.98rem]">{it.name}</h3>
                  <p className="text-sm mt-0.5 tabular-nums">
                    <span className="font-semibold text-red">{e.value}</span>
                    <span className="text-sub"> / 기준 {e.limit}</span>
                  </p>
                  <p className="text-xs sm:text-sm text-sub mt-1">{it.tip || it.condition}</p>
                </div>
                <div className="flex gap-2 pt-1">
                  {run && !old && (
                    <button className="btn flex-1 text-sm" onClick={() => setSeek(Math.max(0, e.t - 2))}>
                      <Play size={14} fill="currentColor" />이 순간 다시 보기
                    </button>
                  )}
                  <button className="btn flex-1 text-sm" onClick={() => again(e.section)}>
                    <RotateCcw size={14} />이 구간만 연습
                  </button>
                </div>
              </section>
            )
          })}
        </div>
      )}

      {linkedTheory.length > 0 && (
        <section className="card flex flex-wrap items-center gap-3 justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="h2 flex items-center gap-1.5">
              <BookOpen size={17} className="text-blue" />이번 실수 관련 학과 문항
            </h2>
            <p className="text-xs sm:text-sm text-sub mt-0.5">
              감점된 항목과 관련된 법규·안전운전 문항 {linkedTheory.length}개를 바로 복습할 수 있어요.
            </p>
          </div>
          <button
            className="btn btn-main shrink-0 text-sm"
            onClick={() => startDrill('practice', '실수 연계 학과 복습', linkedTheory.map((q) => q.id))}
          >
            {linkedTheory.length}문항 풀기
          </button>
        </section>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <button className="btn btn-main" onClick={() => start(cfg)}>
          <RotateCcw size={16} />다시 한 번
        </button>
        <a className="btn" href={'#/' + test + '/logs'}>
          기록 목록
        </a>
      </div>
    </Page>
  )
}

function RunChart({
  series,
  events,
  maxSpeed,
  onSeek,
}: {
  series: ReturnType<typeof analyzeRun>['series']
  events: { t: number }[]
  maxSpeed: number
  onSeek: (t: number) => void
}) {
  const duration = Math.max(1, series.at(-1)!.t),
    W = 520,
    H = 136,
    px = (t: number) => 12 + (t / duration) * (W - 24),
    pySpeed = (v: number) => H - 20 - Math.min(1, v / maxSpeed) * (H - 34),
    pyRpm = (r: number) => H - 20 - Math.min(1, r / 5000) * (H - 34)
  const speedLine = series.map((p) => `${px(p.t).toFixed(1)},${pySpeed(p.speed).toFixed(1)}`).join(' ')
  const speedArea = `${px(series[0].t).toFixed(1)},${H - 20} ${speedLine} ${px(series.at(-1)!.t).toFixed(1)},${H - 20}`
  const rpmLine = series.map((p) => `${px(p.t).toFixed(1)},${pyRpm(p.rpm).toFixed(1)}`).join(' ')
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full bg-sunk border border-line/70 rounded-xl cursor-pointer"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
          onSeek(ratio * duration)
        }}
      >
        <defs>
          <linearGradient id="speedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#19bfa2" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#19bfa2" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1="12"
            x2={W - 12}
            y1={H - 20 - r * (H - 34)}
            y2={H - 20 - r * (H - 34)}
            stroke="var(--c-line)"
            strokeDasharray="3 4"
          />
        ))}
        <polygon points={speedArea} fill="url(#speedFill)" />
        <polyline points={rpmLine} fill="none" stroke="#e59b24" strokeWidth="1.6" opacity=".8" />
        <polyline points={speedLine} fill="none" stroke="#16b397" strokeWidth="2.4" strokeLinecap="round" />
        {events.map((ev, i) => (
          <g key={i}>
            <line x1={px(ev.t)} x2={px(ev.t)} y1="10" y2={H - 18} stroke="#e03645" strokeDasharray="3 3" strokeWidth="1.5" />
            <circle cx={px(ev.t)} cy="13" r="4" fill="#e03645" />
          </g>
        ))}
        <text x="14" y={H - 5} fill="var(--c-sub)" fontSize="10">
          0초
        </text>
        <text x={W - 14} y={H - 5} fill="var(--c-sub)" fontSize="10" textAnchor="end">
          {Math.round(duration)}초
        </text>
      </svg>
      <div className="flex flex-wrap gap-4 text-xs text-sub mt-1.5 px-1">
        <span>
          <b style={{ color: '#16b397' }}>━</b> 속도 (최대 {Math.round(maxSpeed)} km/h 기준)
        </span>
        <span>
          <b style={{ color: '#e59b24' }}>━</b> 엔진 RPM
        </span>
        {events.length > 0 && (
          <span>
            <b style={{ color: '#e03645' }}>●</b> 감점 시점 ({events.length}건)
          </span>
        )}
      </div>
    </div>
  )
}

export default function Simulation() {
  const { parts, query } = useRoute()
  const [layout, set] = useState<[Layout, Layout, Layout, City, Route[]]>()
  const [error, fail] = useState(false)
  const [cfg] = useState<Config | null>(() => JSON.parse(sessionStorage.getItem('sim.start') || 'null'))
  useEffect(() => {
    Promise.all(
      ['skill_course_01', 'skill_course_02', 'skill_course_03', 'road_map', 'road_routes'].map((name) =>
        fetch('./data/sim/' + name + '.json').then((r) => {
          if (!r.ok) throw Error(name)
          return r.json()
        }),
      ),
    )
      .then((rows) => set(rows as [Layout, Layout, Layout, City, Route[]]))
      .catch(() => fail(true))
  }, [])
  if (!layout) return error ? <LoadError /> : <Loading />
  const [c1, c2, c3, map, routes] = layout
  const skills = [c1, c2, c3].map(skillTrack)
  const roads = routes.map((r) => roadTrack(c1, map, r))
  const track = (cfg?.test === 'road' ? roads : skills)[cfg?.route ?? 0] ?? skills[0]
  if (parts[1] === 'result') return <Result id={+parts[2]} skills={skills} roads={roads} />
  if (parts[1] === 'run' && cfg) return <DevDrive session={{ cfg, track }} />
  const isRoad = query.get('test') === 'road'
  return <Ready key={isRoad ? 'road' : 'skill'} tracks={isRoad ? roads : skills} test={isRoad ? 'road' : 'skill'} />
}
