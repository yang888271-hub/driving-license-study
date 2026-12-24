import type { TestItem } from '../lib/types'
import { go } from '../ui/router'
import { save } from './store'
import { rng, type Config, type Track } from './core/track'
import type { Sample } from './core/run'
import { condition, icy, PACE } from './core/condition'
import type { Vehicle, ControlState } from './core/vehicle'
import { roadJudge } from './judge/road'
import type { Actor } from './traffic/city'
import { skillJudge } from './judge/skill'
import type { Incident } from './judge/events'
import { marks } from './judge/events'
import { scoreMarks } from '../lib/marks'
import { say } from './audio/sound'

export type Session = { track: Track; cfg: Config }
export type Replay = { frames: Sample[]; phase: number; seek: number; events?: Incident[]; close: () => void }
export function driver({ track, cfg }: Session, items: TestItem[], replay?: Replay, passScore = 80) {
  const section = track.sections[cfg.section]
  const exam = cfg.mode === 'exam'
  const road = track.city ? roadJudge(track, cfg, items) : null
  const { judge, state } = road ?? skillJudge(track, cfg, items)
  const frames: Sample[] = []
  const flags = {
    actors: [] as Actor[],
    crash: false,
    paused: false,
    ended: false,
    retry: -1,
    delay: 0,
    warning: '',
    // 연습에서 안전 운전을 돕는 말, 구간별 정밀 코칭, 앞차까지의 거리
    advice: '',
    coach: '',
    lead: Infinity,
    alarm: false,
    bumped: 0,
    verdict: '' as '' | '합격' | '불합격' | '실격',
    gone: false,
    spoken: '',
    t: 0,
    s: 0,
    phase: replay?.phase ?? state.phase,
    top: false,
    help: !exam && cfg.help !== false,
    seek: replay?.seek ?? 0,
    playing: true,
    rate: 1,
  }
  const course =
    (track.route ? track.route.name + ' 노선 · ' : track.data.name ? '장내 ' + track.data.name + ' · ' : '') +
    (exam ? '실전' : '연습') +
    ' · ' +
    (section?.label ?? '전체 코스')
  /** 지금 자리의 노면과 바람 */
  const around = () => condition(cfg, track, state.s, state.t)
  let ticks = 0
  function reset(a: Vehicle) {
    Object.assign(a, track.at(section?.start ?? 0))
    // 연료는 탈 때마다 다르고, 엔진은 차가운 상태에서 시작한다.
    a.fuel = 0.08 + 0.85 * rng(cfg.seed + 17)()
    a.heat = 0.08
  }
  function record(a: Vehicle, c: ControlState) {
    frames.push({
      s: state.s,
      actors: flags.actors.map((o) => ({ ...o })),
      a: { ...a },
      c: { ...c, gaze: { ...c.gaze } },
      t: flags.t,
    })
  }
  function advance(a: Vehicle, c: ControlState, head: { left: number; right: number }) {
    if (replay) {
      flags.seek = Math.min(flags.seek + (flags.playing ? flags.rate / 60 : 0), replay.frames.at(-1)!.t)
      const f = replay.frames[Math.min(replay.frames.length - 1, Math.round(flags.seek * 10))]
      Object.assign(a, f.a)
      Object.assign(c, f.c, { gaze: { ...f.c.gaze } })
      flags.t = f.t
      flags.s = f.s
      flags.actors = f.actors ?? []
      state.s = f.s
      state.hint =
        `다시 보기 (${flags.rate}×) · ` +
        f.t.toFixed(1) +
        '초 · ' +
        Math.round(c.throttle * 100) +
        '% 가속 · ' +
        Math.round(c.brake * 100) +
        '% 제동'
      return
    }
    if (flags.ended) return
    const count = state.events.length,
      old = state.s
    judge(a, c, head)
    if (road) flags.actors = road.actors
    if (road && state.done && cfg.mode === 'free') {
      flags.ended = true
      state.hint = '주행 종료 · 설정에서 나가세요'
    }
    if (road?.env.collision || state.events.slice(count).some((e) => e.itemId === 'skill_dq_accident')) flags.crash = true
    flags.t = state.t
    flags.s = state.s
    flags.alarm = state.order === '돌발!'
    if (track.bumps?.some((u) => old < u && state.s >= u)) flags.bumped++
    flags.lead = Math.min(
      ...flags.actors
        .filter((o) => o.kind !== 'person' && !o.cross && o.v >= 0 && Math.abs(o.d - state.d) < 1.7 && o.s > state.s)
        .map((o) => o.s - state.s - a.base - 3.3),
    )
    const { weather = 'clear' } = cfg,
      bad = PACE[weather] < 1,
      most = track.city
        ? (state.s >= track.city.zone[0] && state.s <= track.city.zone[1]
            ? track.city.schoolLimit
            : track.city.limit) * PACE[weather]
        : Infinity
    const tunnel = track.city?.tunnel,
      work = track.workZone
    const tips: [unknown, string][] = [
      [
        tunnel && state.s > tunnel[0] - 45 && state.s < tunnel[1] && c.headlight === 'off',
        '터널 구간이에요 · 전조등(하향)을 켜세요 · F',
      ],
      [
        work && state.s > work[0] - 55 && state.s < work[1],
        '우측 도로 공사 구간이에요 · 왼쪽 차로로 서행 통과하세요',
      ],
      [weather === 'night' && c.headlight === 'off', '전조등을 켜세요 · F'],
      [weather === 'sunset' && c.headlight === 'off', '해 질 녘이에요 · 시인성을 위해 전조등을 켜 두세요 · F'],
      [weather === 'fog' && c.headlight === 'off', '안개에서는 하향등을 켜세요 · F'],
      [weather === 'fog' && c.headlight === 'high', '상향등은 안개에 되비쳐요 · 하향으로 바꾸세요'],
      [(weather === 'rain' || weather === 'snow') && !c.wiper, '와이퍼를 켜세요 · T'],
      [[0, 20, 45].some((ahead) => icy(cfg, track, state.s + ahead)), '빙판이에요 · 급제동과 급조향을 피하세요'],
      [
        a.v > 5 && flags.lead < a.v * (bad ? 2 : 1.3),
        '앞차와 가까워요 · ' + (bad ? '3초' : '2초') + ' 이상 간격을 두세요',
      ],
      [bad && a.v * 3.6 > most + 3, '날씨가 나빠요 · ' + most.toFixed(0) + ' km/h 이하로 줄이세요'],
      [Math.abs(around().wind) > 7 && a.v > 8, '옆바람이 불어요 · 두 손으로 핸들을 바로잡으세요'],
      [cfg.flat && a.v > 8, '타이어 공기압이 낮아요 · 차가 오른쪽으로 쏠려요'],
    ]
    flags.advice =
      exam || cfg.help === false || a.v < 1 || flags.alarm || road?.env.sudden
        ? ''
        : (tips.find(([on]) => on)?.[1] ?? '')
    flags.coach = !exam && cfg.help !== false && 'coach' in state ? (state as { coach: string }).coach : ''
    if (cfg.mode !== 'free' && ticks++ % 6 === 0) record(a, c)
    const line = exam ? state.order : state.hint
    if (cfg.voice && cfg.help !== false && line !== flags.spoken) {
      if (line) say(line)
      flags.spoken = line
    }
    for (let i = count; i < state.events.length; i++) {
      const event = state.events[i]
      const it = items.find((it) => it.id === event.itemId)!
      if (!exam) {
        flags.warning = (it.disqualify ? '실격 · ' : '−' + it.penalty + '점 · ') + it.name
        flags.delay = 150
      }
      if (it.disqualify) {
        if (!exam) {
          flags.retry = cfg.section >= 0 ? cfg.section : event.section
          flags.warning += ' · 구간 재시작'
          return
        }
        state.done = true
      }
    }
    if (flags.delay > 0) flags.delay--
    if (state.done && cfg.mode !== 'free') {
      flags.ended = true
      record(a, c)
      state.hint = '결과를 저장하고 있어요'
      const total = scoreMarks(marks(state.events), items)
      if (exam) {
        flags.verdict = total.disqualified ? '실격' : total.score >= passScore ? '합격' : '불합격'
        if (cfg.voice)
          say(
            flags.verdict === '합격'
              ? '축하합니다. 합격입니다. 안전하게 하차해 주세요'
              : '시험이 끝났습니다. ' + flags.verdict + '입니다. 하차해 주세요',
          )
      }
      void save(
        { cfg, events: state.events, paused: flags.paused, duration: state.t, phase: flags.phase },
        frames,
        items,
        course,
      )
        .then(async (id) => {
          // 실전은 발표를 듣고 나서 결과지를 보여 준다.
          if (exam) await new Promise((r) => setTimeout(r, 4500))
          if (!flags.gone) go('/sim/result/' + id, true)
        })
        .catch(() => {
          state.hint = '저장 공간이 부족해 결과를 저장하지 못했습니다'
        })
    }
  }
  // 실전에서는 시험관 지시만, 연습에서는 도움말까지 보여 준다.
  const caption = () => (exam && !replay && !flags.ended ? state.order : state.notice || flags.advice || state.hint)
  return { advance, flags, state, reset, exam, caption, around }
}
