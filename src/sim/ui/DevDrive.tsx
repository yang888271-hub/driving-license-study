import { examCar, lastExamCar, rememberExamCar } from '../core/examCar'
import { useEffect, useRef, useState } from 'react'
import { driver, type Session, type Replay } from '../session'
import { sound } from '../audio/sound'
import { go } from '../../ui/router'
import { Pause, Scan, PanelsTopLeft, View, CarFront } from 'lucide-react'
import { LICENSE } from '../../lib/exam'
import { Cockpit } from './Cockpit'
import { Options, defaults, fullscreen } from './Options'
import { Boarding, Terminal, Verdict, WalkAround, type WalkSide } from './Exam'
import { windshield } from '../render/wet'
import { readPad, rumble, loadPad } from '../input/gamepad'
import { tiltSensor } from '../input/tilt'
import { pointers } from '../input/pointer'
import { tutorial, instruction } from '../core/tutorial'
import { selectors, type Mirror } from '../core/vehicle'
import { tunnelDepth } from '../core/track'
import { useData } from '../../ui/data'
import { hill, step, stopping, vehicle } from '../core/vehicle'
import { fixedLoop } from '../core/loop'
import { keyboard } from '../input/keyboard'
import { scene } from '../render/scene'
import './drive.css'

export default function DevDrive({ session, replay }: { session?: Session; replay?: Replay }) {
  const { settings, criteria } = useData()
  const [license, setLicense] = useState(() => session?.cfg.license ?? lastExamCar(settings.licenseType))
  const [inspect, setInspect] = useState(false)
  const [focus, setFocus] = useState(false)
  const [top, overhead] = useState(false)
  const [playing, play] = useState(true)
  const [rate, setRate] = useState(1)
  const scrub = useRef<HTMLInputElement>(null)
  const seekTo = useRef((_: number) => {})
  const toggles = useRef({ top, playing, rate })
  toggles.current = { top, playing, rate }
  const [failed, fail] = useState(false)
  const [paused, pause] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const togglePause = useRef(() => {})
  const reset = useRef((_: number, _teach?: boolean) => {})
  const action = useRef((_: string) => {})
  const [prefs, setPrefs] = useState(defaults)
  const config = useRef(prefs)
  const sensor = useRef<ReturnType<typeof tiltSensor> | null>(null)
  useEffect(() => {
    if (!prefs.tilt || !root.current) return
    sensor.current = tiltSensor(root.current)
    return () => {
      sensor.current?.dispose()
      sensor.current = null
    }
  }, [prefs.tilt])
  const [zoom, setZoom] = useState<Mirror | null>(null)
  const [portrait, setPortrait] = useState(() => matchMedia('(orientation: portrait)').matches)
  const [rotate, setRotate] = useState(false)
  const [lesson, teach] = useState(() => {
    try {
      return !replay && !localStorage.getItem('sim.learned')
    } catch {
      return true
    }
  })
  const [intro, setIntro] = useState(lesson)
  const lessonActive = useRef(lesson)
  function finish() {
    lessonActive.current = false
    teach(false)
    try {
      localStorage.setItem('sim.learned', '1')
    } catch {
      /* storage blocked */
    }
  }
  useEffect(() => {
    const media = matchMedia('(orientation: portrait)')
    const change = () => {
      setPortrait(media.matches)
      setRotate(false)
    }
    media.addEventListener('change', change)
    return () => {
      media.removeEventListener('change', change)
      screen.orientation?.unlock?.()
    }
  }, [])
  // 실전은 응시표를 확인하고 탑승해야 시작하고, 도로주행은 3D 차량 주변 점검을 거친다.
  const needWalk =
    !!session?.track.city &&
    !replay &&
    session.cfg.mode !== 'free' &&
    (session.cfg.mode === 'exam' || session.cfg.inspection < 4)
  const [boarded, enter] = useState(replay || session?.cfg.mode !== 'exam')
  const [walking, setWalking] = useState(needWalk)
  const [walkSide, setWalkSide] = useState<WalkSide>('front')
  const [walkChecked, setWalkChecked] = useState<WalkSide[]>(() =>
    (['front', 'right', 'rear', 'left'] as WalkSide[]).slice(0, Math.max(1, session?.cfg.inspection ?? 0)),
  )
  const walkRef = useRef<WalkSide | null>(needWalk ? 'front' : null)
  const shownRef = useRef(boarded)
  shownRef.current = boarded
  const aboard = useRef(boarded && !needWalk)
  const board = useRef(() => {})
  const enterDoor = useRef(() => {})
  const [verdict, announce] = useState('')
  const manual = LICENSE[license].manual
  useEffect(() => {
    if (failed) return
    const host = root.current!
    const canvas = host.querySelector('canvas')!
    let run =
      session && (!intro || replay)
        ? driver(session, criteria[session.cfg.test].items, replay, criteria[session.cfg.test].meta.passScore)
        : undefined
    const pad = loadPad()
    const audioEngine = sound()
    const enable = () => {
      if (session?.cfg.voice && !replay) audioEngine.enable()
    }
    const view = scene(canvas, run ? session?.track : undefined, {
      weather: session?.cfg.weather ?? 'clear',
      manual,
      sedan: examCar(license).sedan,
      examiner: !!session?.track.city,
    })
    if (!view) {
      fail(true)
      return
    }
    const field = (key: string) => host.querySelector<HTMLElement>('[data-field="' + key + '"]')!
    const speed = field('speed'),
      rpm = field('rpm'),
      gear = field('gear'),
      status = field('status')
    const hint = field('hint'),
      coach = field('coach'),
      grade = field('grade'),
      steer = field('steer')
    function active(button: HTMLElement, enabled: boolean) {
      const value = String(enabled)
      if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value)
    }
    const ignition = field('ignition')
    const beltButton = field('beltButton')
    const parkButton = field('parkButton')
    const pedals = host.querySelectorAll<HTMLElement>('.pedal')
    const wheel = field('wheel'),
      grip = host.querySelector<SVGElement>('.grip')!,
      needles = [field('speedNeedle'), field('rpmNeedle')],
      lamps = host.querySelectorAll<HTMLElement>('[data-lamp]'),
      clock = field('clock'),
      place = field('place'),
      gauges = [field('fuel'), field('heat')],
      falling = session?.cfg.weather === 'rain' || session?.cfg.weather === 'snow',
      glass = windshield(host.querySelector('.glass')!, session?.cfg.weather === 'snow'),
      checks = field('checks')
    const left = field('left'),
      right = field('right'),
      hazard = field('hazard')
    const mirrors = host.querySelectorAll<HTMLElement>('.mirror')
    let guide = tutorial(),
      ticks = 0,
      complete = 0
    let a = vehicle(license),
      keys = keyboard(manual)
    run?.reset(a)
    seekTo.current = (t) => {
      if (run) run.flags.seek = t
    }
    let shaken = 0,
      bumped = 0,
      alarmed = false,
      crashed = false
    let frame = 0,
      last = performance.now(),
      warning = '',
      until = 0,
      stopped = false,
      lost = false
    const touch = pointers(
      host,
      () => keys,
      (side) => setZoom((old) => (old === side ? null : side)),
      () => !stopped,
    )
    function clearInput() {
      touch.clear()
      keys.clear()
    }
    window.addEventListener('orientationchange', clearInput)
    function stop(on: boolean) {
      stopped = on || lost
      pause(stopped)
      clearInput()
      host.classList.remove('wiping')
      last = performance.now()
    }
    board.current = () => {
      last = performance.now()
      if (!session?.cfg.voice) return
      audioEngine.enable()
      audioEngine.play('chime')
    }
    enterDoor.current = () => {
      last = performance.now()
      if (!session?.cfg.voice) return
      audioEngine.enable()
      audioEngine.play('door')
    }
    togglePause.current = () => {
      if (run?.exam && !replay && !stopped) {
        if (run.flags.paused) {
          warning = '일시정지를 이미 사용했습니다'
          until = performance.now() + 1500
          return
        }
        run.flags.paused = true
      }
      stop(!stopped)
    }
    reset.current = (x, learn = false) => {
      guide = tutorial()
      ticks = complete = 0
      lessonActive.current = learn
      teach(learn)
      setZoom(null)
      keys = keyboard(manual)
      a = vehicle(license, x)
      until = 0
      stop(false)
    }
    function down(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLSelectElement) return
      if (!stopped && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault()
      if (e.repeat) return
      if (e.code === 'Escape') {
        togglePause.current()
        return
      }
      if (stopped || !aboard.current || host.classList.contains('upright') || replay) return
      command(e.code)
    }
    action.current = (code) => {
      if (!stopped && aboard.current) {
        command(code)
        keys.release(code)
      }
    }
    function command(code: string) {
      const selection = selectors.find((s) => code === 'select' + s)
      if (!manual && selection) keys.c.selector = selection
      if (code === 'KeyG') audioEngine.play('horn')
      if (code === 'KeyO') keys.c.doorClosed = !keys.c.doorClosed
      if (code === 'KeyI' && keys.c.ignition === 'on' && a.rpm && session?.track.city && a.v > 0.1) {
        keys.c.ignition = 'start'
        return
      }
      if (keys.press(code, a) === 'grind') {
        navigator.vibrate?.(50)
        warning = '변속 실패 · 클러치를 끝까지 밟으세요'
        until = performance.now() + 1700
        audioEngine.play('grind')
      }
    }
    const up = (e: KeyboardEvent) => keys.release(e.code)
    const blur = () => stop(true)
    const hide = () => {
      if (document.hidden) blur()
    }
    const loss = (e: Event) => {
      e.preventDefault()
      lost = true
      blur()
    }
    const restore = () => {
      lost = false
      stop(true)
    }
    const advance = fixedLoop(() => {
      keys.update(a.v)
      const c = keys.c
      const tilt = sensor.current?.get()
      if (tilt !== undefined && !keys.drag.wheel) c.steer = tilt
      if (!replay) readPad(pad, c, manual)
      if (run?.flags.retry !== undefined && run.flags.retry >= 0 && session) {
        if (--run.flags.delay <= 0) {
          const cfg = { ...session.cfg, section: run.flags.retry }
          run = driver(
            { track: session.track, cfg },
            criteria[cfg.test].items,
            undefined,
            criteria[cfg.test].meta.passScore,
          )
          ticks = 0
          host.classList.remove('crash')
          a = vehicle(license)
          clearInput()
          keys = keyboard(manual)
          run.reset(a)
        }
        return
      }
      if (!replay && !run?.flags.ended) step(a, c, run ? session!.track.height : hill, run?.around())
      if (run) {
        run.flags.playing = toggles.current.playing
        run.flags.rate = toggles.current.rate
        run.advance(a, c, keys.checks.head)
        host.classList.toggle('crash', run.flags.crash)
      }
      ticks++
      if (lessonActive.current) {
        guide.advance(a, c)
        if (guide.stage === 6 && ++complete >= 120) finish()
      }
      if (c.ignition === 'start') {
        c.ignition = 'on'
        if (!a.rpm) {
          warning = manual ? '클러치를 밟고 I로 다시 시동을 거세요' : 'P 또는 N에서 I로 시동을 거세요'
          until = performance.now() + 1800
        }
      }
    })
    let preview = 3,
      previous = config.current
    function loop(now: number) {
      frame = requestAnimationFrame(loop)
      if (previous !== config.current) {
        previous = config.current
        preview = 3
      }
      if (intro && session && !lessonActive.current) {
        setIntro(false)
        return
      }
      if (run) run.flags.top = toggles.current.top
      if (stopped || !aboard.current || host.classList.contains('upright')) {
        audioEngine.quiet()
        last = now
        if (!lost && shownRef.current && walkRef.current) {
          view!.draw(a, keys.c, config.current, {
            t: now / 1000,
            phase: run?.flags.phase ?? 0,
            help: false,
            top: false,
            walk: walkRef.current,
          })
        } else if (!lost && preview > 0) {
          view!.draw(a, keys.c, config.current, run?.flags)
          preview--
        }
        return
      }
      preview = 3
      const span = Math.max(0, now - last) / 1000
      advance(span)
      last = now
      view!.draw(a, keys.c, config.current, run?.flags)
      const c = keys.c
      const flags = run?.flags,
        around = run?.around()
      const swings = glass.frame(Math.min(0.1, span), c.wiper, Math.abs(a.v), falling ? mirrors : [])
      if (flags?.ended) audioEngine.quiet()
      else
        audioEngine.frame(a, c, now / 1000, {
          rain: session?.cfg.weather === 'rain',
          wind: around?.wind ?? 0,
          wiper: swings,
          tunnel: session?.track.city?.tunnel ? tunnelDepth(session.track, run?.state.s ?? 0) : 0,
          siren: Math.min(
            ...(flags?.actors ?? []).map((o) => (o.kind === 'ambulance' ? Math.abs(o.s - run!.state.s) : Infinity)),
          ),
        })
      if (flags) {
        if (flags.bumped !== bumped) {
          bumped = flags.bumped
          view!.jolt(Math.min(2.4, Math.abs(a.v) * 0.24))
          audioEngine.play('bump')
          navigator.vibrate?.(40)
          if (!config.current.reduce) rumble(0.9, 0.5, 160)
        }
        if (flags.alarm && !alarmed) {
          audioEngine.play('alarm')
          navigator.vibrate?.([120, 60, 120])
        }
        alarmed = flags.alarm
        if (flags.crash && !crashed) audioEngine.play('crash')
        crashed = flags.crash
        host.classList.toggle('alarm', alarmed)
        if (flags.verdict) announce(flags.verdict)
        if (clock) {
          clock.textContent =
            String(Math.floor(flags.t / 60)).padStart(2, '0') + ':' + String(Math.floor(flags.t % 60)).padStart(2, '0')
          place.textContent = session!.track.city
            ? (Math.max(0, run!.state.s) / 1000).toFixed(1) + ' / ' + (session!.track.length / 1000).toFixed(1) + ' km'
            : session!.track.sections[run!.state.section].label
        }
      }
      if (replay && scrub.current && run) scrub.current.value = String(run.flags.seek)
      speed.textContent = (a.v * 3.6).toFixed(1)
      rpm.textContent = Math.round(a.rpm) + ' RPM'
      rpm.style.color = a.rpm >= 4000 ? '#ff8678' : ''
      active(ignition, a.rpm > 0)
      active(beltButton, c.seatbelt)
      active(parkButton, c.parkingBrake)
      gear.textContent = String(manual ? c.gear : c.selector)
      if (host.dataset.gear !== gear.textContent) host.dataset.gear = gear.textContent
      grade.textContent =
        (Math.tan(a.pitch) * 100).toFixed(1) + '%  ·  ' + (run?.state.s ?? a.x).toFixed(1) + ' m'
      if (flags?.help && !replay && a.v > 2)
        grade.textContent =
          '정지거리 약 ' +
          Math.round(stopping(a.v, around)) +
          ' m' +
          (flags.lead < 90 ? ' · 앞차 ' + Math.round(Math.max(0, flags.lead)) + ' m' : '') +
          (Math.abs(around!.wind) > 2 ? ' · 옆바람 ' + (around!.wind > 0 ? '→ ' : '← ') + Math.abs(around!.wind).toFixed(0) + ' m/s' : '')
      const angle = c.steer * (config.current.fast ? 180 : 540)
      steer.textContent = '조향 ' + Math.round(angle) + '°'
      if (toggles.current.top) wheel.style.transform = grip.style.transform = 'rotate(' + angle + 'deg)'
      ;[Math.abs(a.v * 3.6) / 140, a.rpm / 6000].forEach((part, i) => {
        if (needles[i].tagName.toLowerCase() === 'path') {
          needles[i].style.strokeDashoffset = String(100 * (1 - Math.min(1, part)))
        } else needles[i].style.transform = 'rotate(' + (-120 + 240 * Math.min(1, part)) + 'deg)'
      })
      const on: Record<string, unknown> = {
        belt: !c.seatbelt,
        park: c.parkingBrake,
        battery: !a.rpm,
        engine: a.stalled,
        door: !c.doorClosed,
        low: c.headlight === 'low',
        high: c.headlight === 'high',
        wiper: c.wiper,
        fuel: a.fuel < 0.12,
        heat: a.heat > 0.85,
        tire: session?.cfg.flat,
        ice: session?.cfg.weather === 'snow',
      }
      gauges.forEach((m, i) => (m.style.transform = 'translateX(' + 32 * Math.min(1, i ? a.heat : a.fuel) + 'px)'))
      const sliding = a.slip && !flags?.ended
      host.classList.toggle('abs', sliding && c.brake > 0.1)
      if (!config.current.reduce && !flags?.ended && now > shaken + 110) {
        shaken = now
        // 노면의 잔진동은 약하게, 미끄러질 때는 강하게
        if (sliding) {
          rumble(0.55, 0.9)
          navigator.vibrate?.(35)
        } else if (Math.abs(a.v) > 3) rumble(0, Math.min(0.16, Math.abs(a.v) * 0.009))
      }
      lamps.forEach((m) => m.classList.toggle('on', !!on[m.dataset.lamp!]))
      left.classList.toggle('lit', c.hazard || c.blinker === 'left')
      right.classList.toggle('lit', c.hazard || c.blinker === 'right')
      hazard.classList.toggle('lit', c.hazard)
      mirrors.forEach((m) => m.classList.toggle('held', m.dataset.input === c.gaze.mirror))
      const ago = ticks / 60 - 1.5
      checks.textContent =
        keys.checks.head.left > ago
          ? '왼쪽 사각 확인'
          : keys.checks.head.right > ago
            ? '오른쪽 사각 확인'
            : Object.values(keys.checks.mirror).some((t) => t > ago)
              ? '거울 확인'
              : ''
      status.textContent = [
        a.rpm ? '시동 ON' : a.stalled ? '시동 꺼짐' : '시동 전',
        c.doorClosed ? '' : '문 열림',
        c.seatbelt ? '안전띠 ✓' : '안전띠 ✕',
        c.parkingBrake ? 'Ⓟ 잠김' : 'Ⓟ 해제',
        keys.locked ? '클러치 고정' : '',
        c.headlight === 'high' ? '상향' : c.headlight === 'low' ? '하향' : '',
        c.wiper ? '와이퍼' : '',
        c.hazard ? '비상등' : c.blinker === 'left' ? '◀ 좌회전' : c.blinker === 'right' ? '우회전 ▶' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      const stage = lessonActive.current ? guide.stage : -1
      hint.textContent =
        now < until
          ? warning
          : run && session?.cfg.help === false && !replay && !run.flags.ended
            ? '자유 주행'
            : run
              ? run.flags.delay > 0
                ? run.flags.warning
                : run.caption()
              : (stage >= 0 && stage < 6 ? stage + 1 + '/6  ' : '') + instruction(a, c, stage, keys.locked)
      hint.classList.toggle('cruising', hint.textContent === '자유 주행')
      hint.hidden = !hint.textContent
      coach.textContent = flags?.coach ?? ''
      coach.hidden = !coach.textContent
      pedals.forEach((m) => {
        const value = c[m.dataset.input as 'brake' | 'clutch' | 'throttle']
        m.style.setProperty('--depth', Math.round(100 * value) + '%')
        m.lastElementChild!.textContent = Math.round(100 * value) + '%'
      })
    }
    window.addEventListener('pointerdown', enable)
    window.addEventListener('keydown', enable)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hide)
    canvas.addEventListener('webglcontextlost', loss)
    canvas.addEventListener('webglcontextrestored', restore)
    stop(false)
    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hide)
      canvas.removeEventListener('webglcontextlost', loss)
      canvas.removeEventListener('webglcontextrestored', restore)
      window.removeEventListener('orientationchange', clearInput)
      window.removeEventListener('pointerdown', enable)
      window.removeEventListener('keydown', enable)
      audioEngine.dispose()
      touch.dispose()
      view.dispose()
      if (run) run.flags.gone = true
    }
  }, [license, manual, failed, intro])
  useEffect(() => {
    if (!navigator.wakeLock || paused) return
    let lock: WakeLockSentinel | undefined,
      ended = false
    void navigator.wakeLock
      .request('screen')
      .then((l) => {
        if (ended) void l.release()
        else lock = l
      })
      .catch(() => {})
    return () => {
      ended = true
      void lock?.release()
    }
  }, [paused])
  if (failed)
    return (
      <section className="card m-6">
        WebGL 2를 시작할 수 없어 연습장을 열지 못했어요. 브라우저 그래픽 가속 설정을 확인하세요.{' '}
        <a className="text-blue" href={session?.track.city ? '#/road/cards' : '#/skill/course'}>
          코스 익히기
        </a>
      </section>
    )
  const toggle = () => togglePause.current()
  return (
    <div
      className={
        'drive' + (portrait ? (rotate ? ' rotated' : ' upright') : '') + (prefs.reduce ? ' reduced' : '')
      }
      style={{ '--lift': Math.max(0, prefs.seat) * 1.55 + 'cqh' } as React.CSSProperties}
      data-focus={focus && !top && !lesson && !replay}
      data-cabin={examCar(license).sedan ? 'sedan' : 'truck'}
      data-inspect={inspect && !top && !paused && !focus && !replay && !walking}
      data-top={top}
      data-weather={session?.cfg.weather}
      data-exam={session?.cfg.mode === 'exam' && !replay}
      data-replay={!!replay}
      data-walk={boarded && walking}
      data-fast={prefs.fast}
      data-mouse={prefs.mouse}
      ref={root}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas data-input="view" aria-label="운전석에서 본 평지와 오르막" />
      <div className="glass">
        <i />
        <i />
        {(session?.cfg.weather === 'rain' || session?.cfg.weather === 'snow') && <canvas />}
      </div>
      {(['left', 'room', 'right'] as const).map((side, i) => (
        <button
          key={side}
          className={'mirror ' + side + (zoom === side ? ' zoomed' : '')}
          data-input={side}
          aria-label={['왼쪽 거울', '룸미러', '오른쪽 거울'][i]}
          aria-pressed={zoom === side}
        />
      ))}
      <header>
        <div className="captions">
          <aside data-field="hint" />
          <small className="coach" data-field="coach" hidden />
        </div>
        {lesson && <button onClick={finish}>건너뛰기</button>}
      </header>
      {!top && !lesson && !replay && !walking && boarded && (
        <button className="focusMode" aria-pressed={focus} aria-label={focus ? '조작 버튼 표시' : '시야 집중 모드'}
          title={focus ? '조작 버튼 표시' : '시야 집중 모드 · 키보드 또는 패드로 조작'}
          onClick={() => setFocus(!focus)}>
          {focus ? <PanelsTopLeft size={18} /> : <Scan size={18} />}
          {focus ? '버튼 표시' : '집중'}
        </button>
      )}
      <button className="pause" aria-label="일시정지 및 설정" onClick={toggle}>
        <Pause size={20} />
      </button>
      {session && !lesson && (replay || session.cfg.mode !== 'exam') && (
        <button className="overhead" onClick={() => overhead(!top)}>
          {top ? <CarFront size={17} /> : <View size={17} />} {top ? '운전석' : '위에서'}
        </button>
      )}
      {session?.cfg.mode === 'exam' && !replay && <Terminal session={session} />}
      {session && !boarded && (
        <Boarding
          session={session}
          board={() => {
            enter(true)
            board.current()
            if (!walking) aboard.current = true
          }}
        />
      )}
      {session && boarded && walking && (
        <WalkAround
          side={walkSide}
          checked={walkChecked}
          exam={session.cfg.mode === 'exam'}
          flat={session.cfg.flat}
          look={(side) => {
            walkRef.current = side
            setWalkSide(side)
            setWalkChecked((prev) => (prev.includes(side) ? prev : [...prev, side]))
          }}
          enterCar={() => {
            session.cfg.inspection = Math.max(session.cfg.inspection, walkChecked.length)
            walkRef.current = null
            setWalking(false)
            aboard.current = true
            enterDoor.current()
          }}
        />
      )}
      {verdict && <Verdict text={verdict} />}
      {replay && (
        <div className="scrub">
          <button onClick={() => play(!playing)}>{playing ? '정지' : '재생'}</button>
          <button
            aria-label="5초 뒤로"
            onClick={() => {
              const next = Math.max(0, +(scrub.current?.value ?? 0) - 5)
              seekTo.current(next)
              if (scrub.current) scrub.current.value = String(next)
            }}
          >
            −5초
          </button>
          <div className="timeline">
            <input
              aria-label="다시 보기 시간"
              type="range"
              min={0}
              max={replay.frames.at(-1)!.t}
              step={0.1}
              ref={scrub}
              onChange={(e) => seekTo.current(+e.target.value)}
            />
            {(replay.events ?? []).map((ev, idx) => {
              const duration = Math.max(0.1, replay.frames.at(-1)!.t)
              return (
                <i
                  key={idx}
                  className="pin"
                  style={{ left: `${Math.min(100, Math.max(0, (ev.t / duration) * 100))}%` }}
                  title={`${ev.t.toFixed(1)}초 감점 지점`}
                  onClick={() => {
                    const target = Math.max(0, ev.t - 2)
                    seekTo.current(target)
                    if (scrub.current) scrub.current.value = String(target)
                  }}
                />
              )
            })}
          </div>
          <button aria-label="재생 배속" onClick={() => setRate(rate === 1 ? 2 : rate === 2 ? 0.5 : 1)}>
            {rate}×
          </button>
          <button onClick={replay.close}>결과</button>
        </div>
      )}
      <Cockpit key={license} manual={manual} sedan={examCar(license).sedan} inspect={setInspect} action={(code) => action.current(code)} />
      {paused && (
        <Options
          exit={session ? (replay ? replay.close : () => go('/sim?test=' + session.cfg.test)) : undefined}
          prefs={prefs}
          change={(opts) => {
            if (top && (opts.seat !== prefs.seat || opts.fov !== prefs.fov)) overhead(false)
            config.current = opts
            setPrefs(opts)
            try {
              localStorage.setItem('sim.prefs', JSON.stringify(opts))
            } catch {
              /* storage blocked */
            }
          }}
          license={license}
          choose={(id) => {
            setLicense(id)
            rememberExamCar(settings.licenseType, id)
          }}
          reset={reset.current}
          resume={toggle}
        />
      )}
      {portrait && !rotate && (
        <article className="orientation">
          <section>
            <h2>가로로 돌려 주세요</h2>
            <button onClick={fullscreen}>전체 화면</button>
            <button onClick={() => setRotate(true)}>화면만 90° 회전</button>
            <a href="#/skill">나가기</a>
          </section>
        </article>
      )}
    </div>
  )
}
