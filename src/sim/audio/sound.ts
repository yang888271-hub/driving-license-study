import type { ControlState, Vehicle } from '../core/vehicle'
import { examCar } from '../core/examCar'

export function say(text: string) {
  if (!('speechSynthesis' in window)) return
  const voice = new SpeechSynthesisUtterance(text)
  voice.lang = 'ko-KR'
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(voice)
}

/** 차종(화물 디젤 vs 승용 가솔린)과 터널 깊이에 따른 합성 음향 목표값을 계산한다. */
export function acousticProfile(
  rpm: number,
  speed: number,
  throttle: number,
  sedan: boolean,
  tunnel: number,
) {
  const t = Math.max(0, Math.min(1, tunnel))
  const v = Math.abs(speed)
  const lowFreq = Math.max(20, rpm / (sedan ? 27 : 34))
  const highFreq = Math.max(20, rpm / (sedan ? 13.5 : 17))
  const lowGain = rpm ? (sedan ? 0.036 + throttle * 0.044 : 0.056 + throttle * 0.054) : 0
  const highGain = rpm ? (sedan ? 0.015 + throttle * 0.022 : 0.024 + throttle * 0.028) : 0
  const lowCutoff = (sedan ? 190 : 135) + rpm * (sedan ? 0.14 : 0.11) + throttle * (sedan ? 420 : 340)
  const highCutoff = (sedan ? 620 : 480) + rpm * (sedan ? 0.34 : 0.27)
  const roadGain = Math.min(0.46, v * 0.017 * (1 + t * 0.58))
  const roadCutoff = 190 + v * 16 + t * 110
  const echoGain = t * 0.42
  return { lowFreq, highFreq, lowGain, highGain, lowCutoff, highCutoff, roadGain, roadCutoff, echoGain }
}

/** 녹음 파일 없이 모든 소리를 그때그때 만들어 낸다. */
export function sound() {
  let ctx: AudioContext | undefined, out: GainNode, echoWet: GainNode, noise: AudioBuffer
  type Loop = { gain: GainNode; filter: BiquadFilterNode; osc?: OscillatorNode }
  let loops: Record<'low' | 'high' | 'road' | 'wind' | 'rain' | 'tire' | 'siren' | 'brake', Loop> | undefined
  let was: { belt: boolean; door: boolean; park: boolean; rpm: number; gear: string; tick: number; wipe: number } | undefined

  let abs = 0
  function enable() {
    if (!window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 2
      // 여러 소리가 겹쳐도 찢어지지 않게 큰 소리만 눌러 준다.
      const limit = ctx.createDynamicsCompressor()
      limit.threshold.value = -9
      limit.knee.value = 6
      limit.ratio.value = 20
      limit.attack.value = 0.002
      limit.release.value = 0.12
      // 누르기 전에 튀어나오는 첫 순간을 받아 낼 여유
      const trim = ctx.createGain()
      trim.gain.value = 0.7
      out.connect(limit).connect(trim).connect(ctx.destination)

      // 터널 안에서 엔진·노면·경적·사이렌이 벽에 반사되는 잔향 버스
      const delay = ctx.createDelay(0.2)
      delay.delayTime.value = 0.068
      const feedback = ctx.createGain()
      feedback.gain.value = 0.34
      const toneFilter = ctx.createBiquadFilter()
      toneFilter.type = 'bandpass'
      toneFilter.frequency.value = 640
      toneFilter.Q.value = 0.7
      echoWet = ctx.createGain()
      echoWet.gain.value = 0
      out.connect(delay)
      delay.connect(toneFilter)
      toneFilter.connect(feedback)
      feedback.connect(delay)
      toneFilter.connect(echoWet)
      echoWet.connect(limit)

      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const loop = (kind: OscillatorType | null, filter: BiquadFilterType, freq: number, q = 0.7): Loop => {
        const gain = ctx!.createGain(),
          f = ctx!.createBiquadFilter()
        gain.gain.value = 0
        f.type = filter
        f.frequency.value = freq
        f.Q.value = q
        f.connect(gain).connect(out)
        if (kind) {
          const osc = ctx!.createOscillator()
          osc.type = kind
          osc.connect(f)
          osc.start()
          return { gain, filter: f, osc }
        }
        const src = ctx!.createBufferSource()
        src.buffer = noise
        src.loop = true
        src.connect(f)
        src.start()
        return { gain, filter: f }
      }
      loops = {
        low: loop('sawtooth', 'lowpass', 220),
        high: loop('square', 'lowpass', 300),
        road: loop(null, 'lowpass', 260),
        wind: loop(null, 'bandpass', 900),
        rain: loop(null, 'highpass', 2600),
        tire: loop(null, 'bandpass', 1500, 7),
        siren: loop('triangle', 'lowpass', 2400),
        brake: loop(null, 'bandpass', 1100, 3.2),
      }
    }
    // iPhone에서 전화가 오면 'interrupted'가 되므로 멈춘 상태는 모두 다시 켠다.
    if (ctx.state !== 'running') void ctx.resume()
  }
  function tone(freq: number, len: number, gain: number, after = 0, type: OscillatorType = 'sine', to = freq) {
    if (!ctx) return
    const t = ctx.currentTime + after,
      osc = ctx.createOscillator(),
      g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012)
    g.gain.setValueAtTime(gain, t + len * 0.6)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    osc.connect(g).connect(out)
    osc.start(t)
    osc.stop(t + len + 0.02)
  }
  function hiss(freq: number, len: number, gain: number, after = 0, q = 0.8) {
    if (!ctx) return
    const t = ctx.currentTime + after,
      src = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain()
    src.buffer = noise
    f.type = 'bandpass'
    f.frequency.value = freq
    f.Q.value = q
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(f).connect(g).connect(out)
    src.start(t, Math.random())
    src.stop(t + len)
  }
  const effects = {
    chime() {
      tone(784, 0.55, 0.13)
      tone(622, 0.8, 0.13, 0.42)
    },
    alarm() {
      for (let i = 0; i < 6; i++) tone(i % 2 ? 880 : 1175, 0.16, 0.12, i * 0.17, 'square')
    },
    horn() {
      tone(415, 0.5, 0.09, 0, 'sawtooth')
      tone(523, 0.5, 0.08, 0, 'sawtooth')
    },
    start() {
      for (let i = 0; i < 6; i++) hiss(420, 0.1, 0.35, i * 0.085, 2)
      hiss(180, 0.5, 0.5, 0.5)
    },
    stall() {
      for (let i = 0; i < 4; i++) {
        hiss(140, 0.13, 1.6, i * 0.1 + i * i * 0.015)
        hiss(620, 0.08, 0.35, i * 0.1 + i * i * 0.015)
      }
    },
    belt() {
      hiss(2600, 0.04, 0.4)
      hiss(1700, 0.05, 0.4, 0.05)
    },
    door() {
      hiss(170, 0.22, 1.1)
      hiss(900, 0.05, 0.3)
    },
    park() {
      for (let i = 0; i < 5; i++) hiss(2000, 0.03, 0.7, i * 0.055, 3)
    },
    release() {
      hiss(1300, 0.05, 0.35)
      hiss(300, 0.12, 0.5, 0.05)
    },
    gear(sedan = false) {
      hiss(sedan ? 980 : 620, 0.055, sedan ? 0.32 : 0.46)
      hiss(sedan ? 1850 : 1380, 0.03, 0.24, 0.055)
    },
    grind() {
      for (let i = 0; i < 9; i++) hiss(1900, 0.035, 0.45, i * 0.028, 5)
    },
    bump() {
      hiss(90, 0.2, 2.4)
      hiss(110, 0.22, 2, 0.17)
      hiss(560, 0.09, 0.45)
      hiss(620, 0.09, 0.4, 0.17)
    },
    crash() {
      hiss(240, 0.9, 1.6)
      hiss(2200, 0.5, 0.8)
    },
  }
  function set(name: keyof NonNullable<typeof loops>, level: number, freq?: number, tau = 0.06) {
    const l = loops![name],
      t = ctx!.currentTime
    l.gain.gain.setTargetAtTime(level, t, tau)
    if (freq !== undefined) l.filter.frequency.setTargetAtTime(freq, t, tau)
  }
  return {
    enable,
    play(name: keyof typeof effects) {
      if (ctx) effects[name]()
    },
    /** 운전 상태를 매 화면 넘겨 받아 이어지는 소리를 맞추고, 달라진 조작의 소리를 낸다. */
    frame(
      a: Vehicle,
      c: ControlState,
      clock: number,
      around: { rain: boolean; siren: number; wiper: number; wind: number; tunnel?: number },
    ) {
      const sedan = examCar(a.license).sedan
      const now = {
        belt: c.seatbelt,
        door: c.doorClosed,
        park: c.parkingBrake,
        rpm: a.rpm,
        gear: String(a.license === '1m' || a.license === '2m' ? c.gear : c.selector),
        tick: c.hazard || c.blinker !== 'off' ? Math.floor(clock / 0.38) : -1,
        wipe: Math.floor(around.wiper * 2),
      }
      if (ctx && loops) {
        const v = Math.abs(a.v)
        const p = acousticProfile(a.rpm, a.v, c.throttle, sedan, around.tunnel ?? 0)
        // 승용차는 부드러운 삼각·톱니 조화, 화물차는 묵직한 디젤 톱니·사각 조화로 구분한다.
        const highType: OscillatorType = sedan ? 'triangle' : 'square'
        if (loops.high.osc!.type !== highType) loops.high.osc!.type = highType
        set('low', p.lowGain, p.lowCutoff)
        set('high', p.highGain, p.highCutoff)
        loops.low.osc!.frequency.setTargetAtTime(p.lowFreq, ctx.currentTime, 0.04)
        loops.high.osc!.frequency.setTargetAtTime(p.highFreq, ctx.currentTime, 0.04)
        set('road', p.roadGain, p.roadCutoff)
        echoWet.gain.setTargetAtTime(p.echoGain, ctx.currentTime, 0.14)
        set('wind', Math.min(0.05, v * v * 0.00016) + Math.abs(around.wind) * 0.011, 700 + Math.abs(around.wind) * 45)
        // 저속에서 브레이크를 밟을 때의 부드러운 패드 마찰음
        const padRub = c.brake > 0.15 && v > 0.4 && v < 6 && !a.slip ? Math.min(0.026, c.brake * 0.025) : 0
        set('brake', padRub, 900 + v * 95)
        // 바퀴가 잠기지 않게 풀었다 잡는 ABS
        const pulse = a.slip && c.brake > 0.1 ? Math.floor(clock * 14) : 0
        if (pulse && pulse !== abs) hiss(130, 0.05, 0.9)
        abs = pulse
        set('rain', around.rain && (around.tunnel ?? 0) < 0.6 ? 0.018 + v * 0.0011 : 0)
        set('tire', a.slip ? 0.22 : 0)
        const near = around.siren
        loops.siren.osc!.frequency.setTargetAtTime(700 + 620 * Math.abs(((clock * 0.55) % 1) * 2 - 1), ctx.currentTime, 0.02)
        set('siren', near < 160 ? Math.min(0.16, 2.4 / Math.max(8, near)) * (1 - near / 160) : 0)
        if (was) {
          if (was.belt !== now.belt) effects.belt()
          if (was.door !== now.door) effects.door()
          if (was.park !== now.park) effects[now.park ? 'park' : 'release']()
          if (!was.rpm && now.rpm) effects.start()
          if (was.rpm && !now.rpm) effects.stall()
          if (was.gear !== now.gear) effects.gear(sedan)
          if (now.tick >= 0 && was.tick !== now.tick) hiss(now.tick % 2 ? 1950 : 1480, 0.028, 0.6, 0, 5)
          if (was.wipe !== now.wipe) hiss(520, 0.4, 0.12)
        }
      }
      was = now
    },
    quiet() {
      if (loops) for (const name of Object.keys(loops) as (keyof typeof loops)[]) set(name, 0)
      if (echoWet && ctx) echoWet.gain.setTargetAtTime(0, ctx.currentTime, 0.06)
    },
    dispose() {
      void ctx?.close()
      window.speechSynthesis?.cancel()
    },
  }
}
