import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db'
import { LICENSE } from '../../lib/exam'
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
import { Connect } from './Connect'
import DevDrive from './DevDrive'
import { conditions, EXTRAS, WEATHER } from './Exam'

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
  const [license, set] = useState(settings.licenseType)
  const [mode, choose] = useState<Config['mode']>('practice')
  const [section, pick] = useState(-1)
  const [help, assist] = useState(true)
  const [voice, speak] = useState(true)
  const [weather, forecast] = useState<Weather>('clear')
  const [extras, adjust] = useState({ wind: false, load: false, flat: false, dash: test === 'road' })
  const [inspection, check] = useState<string[]>([])
  const road = test === 'road'
  return (
    <Page title={road ? '도로주행 시뮬레이션' : '기능시험 시뮬레이션'} back={'/' + test}>
      <section className="card grid gap-3">
        <h2 className="h2">
          {road ? '가상 도시' : '장내기능'} · {(track.length / 1000).toFixed(2)} km
        </h2>
        {road && (
          <>
            <p>실제 시험 노선이 아니에요</p>
            <div className="flex gap-2">
              {tracks.map((q, i) => (
                <button
                  key={i}
                  className="pick flex-1"
                  aria-pressed={i === route}
                  onClick={() => setRoute(i)}
                >
                  {q.route?.name} 노선
                </button>
              ))}
            </div>
          </>
        )}
        <div className="flex gap-2">
          {(['practice', 'exam', 'free'] as const).map((k, i) => (
            <button
              key={k}
              className="pick flex-1"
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
        <p className="text-sub text-sm">
          {mode === 'exam'
            ? '점수는 종료 후 공개합니다. 일시정지는 한 번만 쓸 수 있어요.'
            : mode === 'practice'
              ? '감점 이유와 예상 바퀴 경로를 보여 줍니다. 실격하면 해당 구간을 다시 시작합니다.'
              : '채점 없이 자유롭게 달립니다.'}
        </p>
        {mode === 'free' && (
          <button className="pick" aria-pressed={help} onClick={() => assist(!help)}>
            경로와 주행 안내 {help ? '켬' : '끔'}
          </button>
        )}
        <select
          aria-label="면허 종류"
          className="field"
          value={license}
          onChange={(e) => set(e.target.value as License)}
        >
          {Object.entries(LICENSE).map(([id, it]) => (
            <option key={id} value={id}>
              {it.label}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          {(Object.keys(WEATHER) as Weather[]).map((k) => (
            <button key={k} className="pick flex-1" aria-pressed={weather === k} onClick={() => forecast(k)}>
              {WEATHER[k]}
            </button>
          ))}
        </div>
        {weather !== 'clear' && (
          <p className="text-sub text-sm">
            {
              {
                rain: '빗길은 정지거리가 길어지고 빨리 돌면 미끄러져요. 와이퍼를 켜고 간격을 넓히세요.',
                snow: '눈길은 정지거리가 3배 가까이 늘어요. 제한속도의 절반으로 달리고, 도로주행의 빙판을 조심하세요.',
                fog: '앞이 60~70 m 정도만 보여요. 하향등을 켜세요. 상향등은 안개에 되비쳐 더 안 보여요.',
                night: '전조등을 켜야 앞이 보여요. 마주 오는 차가 있으면 하향등으로 낮추세요.',
              }[weather]
            }
          </p>
        )}
        <details>
          <summary>
            운전 조건 더하기
            {EXTRAS.some(([k]) => extras[k] && (road || k !== 'dash')) &&
              ' · ' +
                EXTRAS.filter(([k]) => extras[k] && (road || k !== 'dash'))
                  .map(([, name]) => name)
                  .join(', ')}
          </summary>
          <div className="grid gap-2 mt-2">
            {EXTRAS.filter(([k]) => road || k !== 'dash').map(([k, name, about]) => (
              <button
                key={k}
                className="pick text-left"
                aria-pressed={extras[k]}
                onClick={() => adjust({ ...extras, [k]: !extras[k] })}
              >
                <b>
                  {name} {extras[k] ? '켬' : '끔'}
                </b>
                <span className="block text-sm">{about}</span>
              </button>
            ))}
          </div>
        </details>
        {mode === 'practice' && (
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
        )}
        {road && (
          <div>
            <p>탑승 전 주변 확인</p>
            {['앞', '뒤', '왼쪽', '오른쪽'].map((k) => (
              <button
                className="pick mr-2"
                aria-pressed={inspection.includes(k)}
                key={k}
                onClick={() => check([...new Set([...inspection, k])])}
              >
                {k}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-3 items-center">
          <button className="pick" aria-pressed={voice} onClick={() => speak(!voice)}>
            소리 {voice ? '켬' : '끔'}
          </button>
          <button className="btn" onClick={() => say('출발 준비를 해 주세요')}>
            음성 확인
          </button>
        </div>
      </section>
      <details className="card">
        <summary>코스 미리 보기</summary>
        <MapView track={track} frames={[]} events={[]} />
        <p className="text-sm text-sub">
          {road
            ? '편도 2차로 · 제한속도 50 km/h · 어린이보호구역 30 km/h'
            : '출발 → 경사로 → 좌·우회전 → 교차로 → 직각주차 → 가속 → 종료'}
        </p>
      </details>
      <Connect key={license} manual={license === '1m'} />
      <section className="card grid gap-2 text-sm">
        <h2 className="h2">출발 전 확인</h2>
        <p>
          키보드와 터치를 함께 지원해요. 장치에서 안전띠와 시동을 조작하고, 기어를 선택한 뒤 주차브레이크를
          풀어 주세요.
        </p>
        <p>
          {license === '1m'
            ? 'B 안전띠 → I 시동 → Space를 밟고 1단 → P 해제 → Space 놓기'
            : 'B 안전띠 → I 시동 → S를 밟고 ]로 D 선택 → P 해제'}
        </p>
        <p>키보드 제동은 S로 부드럽게, 돌발처럼 급히 멈출 때는 Z로 끝까지 밟으세요.</p>
        <a href="#/sim/dev" className="text-blue">
          조작 익히기와 거울 조정
        </a>
        <p className="text-red">감각은 실제 차와 달라요. 운전 중에는 쓰지 마세요.</p>
        <button
          className="btn btn-main"
          onClick={() =>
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
          }
        >
          시작하기
        </button>
      </section>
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
  return (
    <svg
      className="w-full bg-sunk rounded-xl"
      height="240"
      viewBox={[Math.min(...x) - 20, Math.min(...y) - 20, w, h].join(' ')}
    >
      <polyline points={points(pts)} stroke="#8996a6" fill="none" strokeWidth={Math.max(7, w / 70)} />
      <polyline
        points={points(frames.map((f) => f.a))}
        stroke="#23dbba"
        fill="none"
        strokeWidth={Math.max(2, w / 200)}
      />
      {events.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={Math.max(4, w / 70)} fill="#ec4754" stroke="white" />
      ))}
    </svg>
  )
}
function Result({ id, tracks }: { id: number; tracks: Track[] }) {
  const { criteria, itemById } = useData()
  const log = useLiveQuery(async () => (await db.logs.get(id)) ?? null, [id])
  const run = useLiveQuery(
    async () => (log?.simId ? await db.simRuns.get(log.simId) : undefined),
    [log?.simId],
  )
  const [seek, setSeek] = useState<number | null>(null)
  if (!log?.summary)
    return (
      <Page title="결과" back="/">
        <p>{log === undefined ? '기록을 불러오는 중…' : '저장된 결과가 없어요.'}</p>
      </Page>
    )
  const { summary, score, disqualified, test } = log
  const { cfg, events } = summary
  const track = tracks[test === 'road' ? cfg.route + 1 : 0]
  const passed = score >= criteria[test].meta.passScore && !disqualified
  // 노선이 바뀌기 전의 주행은 지금 지도와 맞지 않는다.
  const old = test === 'road' && cfg.map !== MAP
  if (seek !== null && run && !old)
    return (
      <DevDrive
        session={{ cfg, track }}
        replay={{ frames: run.frames, seek, phase: summary.phase, close: () => setSeek(null) }}
      />
    )
  const again = (section: number) => start({ ...cfg, mode: 'practice', section })
  return (
    <Page title="시뮬레이션 결과" back={'/' + test}>
      <section className="card grid gap-3 relative overflow-hidden">
        {cfg.mode === 'exam' && (
          <span
            aria-hidden="true"
            className={
              'absolute right-4 top-3 rotate-12 rounded-lg border-4 border-double px-3 py-1 text-xl font-extrabold opacity-60 ' +
              (passed ? 'text-blue' : 'text-red')
            }
          >
            {disqualified ? '실격' : passed ? '합격' : '불합격'}
          </span>
        )}
        <div className="flex gap-4 items-center">
          <ScoreSign score={score} passed={passed} />
          <div>
            <h2 className="h2">
              {disqualified ? '실격' : passed ? '합격' : '불합격'} · {log.course}
            </h2>
            <p>
              {LICENSE[cfg.license].label} · {conditions(cfg)} · {Math.floor(summary.duration)}초 {log.memo}
            </p>
          </div>
        </div>
        <p className="text-sub text-sm">
          {test === 'road'
            ? '실제 시험 노선이 아니에요'
            : '앱 기준 · 경사로 3초 정지, 가속 중 상향 변속, 직각주차 바퀴 기준'}
        </p>
        {!old && <MapView track={track} frames={run?.frames ?? []} events={events} />}
        {old ? (
          <p>노선이 바뀌기 전의 주행이라 지도와 다시 보기를 보여 줄 수 없어요. 점수와 감점 기록은 그대로예요.</p>
        ) : run ? (
          <button className="btn" onClick={() => setSeek(0)}>
            다시 보기
          </button>
        ) : (
          <p>다시 보기는 이 기기에서 최근 20회만 보관합니다.</p>
        )}
      </section>
      {test === 'road' && (
        <section className="card">
          <h2 className="h2">직접 확인하세요</h2>
          {criteria.road.items
            .filter((i) => roadKinds[i.id] === '제외')
            .map((i) => (
              <p key={i.id}>
                {i.name} · {i.condition}
              </p>
            ))}
          <p className="text-sub mt-2">추정 항목은 앱 기준입니다. 서행은 20 km/h 이하로 판단해요.</p>
        </section>
      )}
      {events.length === 0 && <p className="card">감점이 없습니다.</p>}
      {events.map((e, i) => {
        const it = itemById.get(e.itemId)
        if (!it) return <p key={i}>이전 버전 채점 항목 · {e.itemId}</p>
        return (
          <section className="card grid gap-2" key={i}>
            <button className="text-left" disabled={!run || old} onClick={() => setSeek(Math.max(0, e.t - 2))}>
              <b>
                {e.t.toFixed(1)}초 · {track.sections[e.section]?.label} · {e.s.toFixed(1)} m {run && !old ? '▷' : ''}
              </b>
              <p className="text-red">
                {roadKinds[it.id] === '추정' ? '[추정] ' : ''}
                {it.name} · {it.disqualify ? '실격' : '−' + it.penalty + '점'}
              </p>
              <p>
                {e.value} / 기준 {e.limit}
              </p>
              <p className="text-sm text-sub">{it.tip || it.condition}</p>
            </button>
            <button className="btn" onClick={() => again(e.section)}>
              이 구간만 다시 하기
            </button>
          </section>
        )
      })}
      <button className="btn btn-main w-full" onClick={() => start(cfg)}>
        다시 한 번
      </button>
      <a className="btn w-full" href={'#/' + test + '/logs'}>
        기록 목록
      </a>
    </Page>
  )
}
export default function Simulation() {
  const { parts, query } = useRoute()
  const [layout, set] = useState<[Layout, City, Route[]]>()
  const [error, fail] = useState(false)
  const [cfg] = useState<Config | null>(() => JSON.parse(sessionStorage.getItem('sim.start') || 'null'))
  useEffect(() => {
    Promise.all(
      ['skill_course_01', 'road_map', 'road_routes'].map((name) =>
        fetch('./data/sim/' + name + '.json').then((r) => {
          if (!r.ok) throw Error(name)
          return r.json()
        }),
      ),
    )
      .then((rows) => set(rows as [Layout, City, Route[]]))
      .catch(() => fail(true))
  }, [])
  if (!layout) return error ? <LoadError /> : <Loading />
  const [base, map, routes] = layout
  const skill = skillTrack(base)
  const roads = routes.map((r) => roadTrack(base, map, r))
  const track = cfg?.test === 'road' ? roads[cfg.route] : skill
  if (parts[1] === 'result') return <Result id={+parts[2]} tracks={[skill, ...roads]} />
  if (parts[1] === 'run' && cfg) return <DevDrive session={{ cfg, track }} />
  return (
    <Ready
      tracks={query.get('test') === 'road' ? roads : [skill]}
      test={query.get('test') === 'road' ? 'road' : 'skill'}
    />
  )
}
