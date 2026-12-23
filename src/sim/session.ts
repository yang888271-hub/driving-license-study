import type { TestItem } from '../lib/types'
import { go } from '../ui/router'
import { save } from './store'
import type { Config, Track } from './core/track'
import type { Sample } from './core/run'
import type { Vehicle, ControlState } from './core/vehicle'
import { roadJudge } from './judge/road'
import type { Actor } from './traffic/city'
import { skillJudge } from './judge/skill'
import { say } from './audio/sound'

export type Session = { track: Track; cfg: Config }
export type Replay = { frames: Sample[]; phase: number; seek: number; close: () => void }
export function driver({ track, cfg }: Session, items: TestItem[], replay?: Replay) {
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
    spoken: '',
    t: 0,
    phase: replay?.phase ?? state.phase,
    top: false,
    help: !exam && cfg.help !== false,
    seek: replay?.seek ?? 0,
    playing: true,
  }
  const course =
    (track.route ? track.route.name + ' 노선 · ' : '') +
    (exam ? '실전' : '연습') +
    ' · ' +
    (section?.label ?? '전체 코스')
  let ticks = 0
  function reset(a: Vehicle) {
    Object.assign(a, track.at(section?.start ?? 0))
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
      flags.seek = Math.min(flags.seek + (flags.playing ? 1 / 60 : 0), replay.frames.at(-1)!.t)
      const f = replay.frames[Math.min(replay.frames.length - 1, Math.round(flags.seek * 10))]
      Object.assign(a, f.a)
      Object.assign(c, f.c, { gaze: { ...f.c.gaze } })
      flags.t = f.t
      flags.actors = f.actors ?? []
      state.s = f.s
      state.hint =
        '다시 보기 · ' +
        f.t.toFixed(1) +
        '초 · ' +
        Math.round(c.throttle * 100) +
        '% 가속 · ' +
        Math.round(c.brake * 100) +
        '% 제동'
      return
    }
    if (flags.ended) return
    const count = state.events.length
    judge(a, c, head)
    if (road) flags.actors = road.actors
    if (road && state.done && cfg.mode === 'free') {
      flags.ended = true
      state.hint = '주행 종료 · 설정에서 나가세요'
    }
    if (road?.env.collision) flags.crash = true
    flags.t = state.t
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
      void save(
        { cfg, events: state.events, paused: flags.paused, duration: state.t, phase: flags.phase },
        frames,
        items,
        course,
      )
        .then((id) => go('/sim/result/' + id, true))
        .catch(() => {
          state.hint = '저장 공간이 부족해 결과를 저장하지 못했습니다'
        })
    }
  }
  // 실전에서는 시험관 지시만, 연습에서는 도움말까지 보여 준다.
  const caption = () => (exam && !replay && !flags.ended ? state.order : state.notice || state.hint)
  return { advance, flags, state, reset, exam, caption }
}
