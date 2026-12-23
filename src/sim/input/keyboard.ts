import { dt } from '../core/loop'
import { controls, selectors, shift, type Mirror, type Vehicle } from '../core/vehicle'

export function keyboard(manual: boolean) {
  const c = controls()
  const held = new Set<string>()
  let locked = false
  const touch: Partial<Record<'clutch' | 'brake' | 'throttle', number>> = {}
  const drag = { wheel: false, look: false }
  let mirror: Mirror | null = null,
    frames = 0,
    returning = 0,
    tick = 0
  const checks = {
    head: { left: -Infinity, right: -Infinity },
    mirror: { left: -Infinity, right: -Infinity, room: -Infinity },
  }
  function pedalTouch(key: keyof typeof touch, value?: number) {
    if (value === undefined) {
      delete touch[key]
      if (key !== 'clutch') c[key] = 0
    } else {
      if (key === 'clutch') locked = false
      touch[key] = c[key] = Math.min(1, Math.max(0, value))
    }
  }
  function press(code: string, car: Vehicle) {
    held.add(code)
    if (code === 'KeyQ' || code === 'KeyE') {
      const side = code === 'KeyQ' ? 'left' : 'right'
      c.blinker = c.blinker === side ? 'off' : side
    }
    if (code === 'KeyH') c.hazard = !c.hazard
    if (code === 'KeyF') c.headlight = c.headlight === 'off' ? 'low' : c.headlight === 'low' ? 'high' : 'off'
    if (code === 'KeyT') c.wiper = !c.wiper
    if (code === 'KeyB') c.seatbelt = !c.seatbelt
    if (code === 'KeyP') c.parkingBrake = !c.parkingBrake
    if (code === 'KeyI') c.ignition = car.rpm ? 'off' : 'start'
    if (manual) {
      if (code === 'Space') locked = false
      if (code === 'KeyC') locked = !locked
      if (code === 'KeyX') {
        held.delete('Space')
        locked = false
        c.clutch = 0
      }
      const keys = ['Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyR']
      const i = keys.indexOf(code)
      if (i >= 0 && !shift(c, (['N', 1, 2, 3, 4, 5, 'R'] as const)[i])) return 'grind'
    } else if (code === 'BracketLeft' || code === 'BracketRight') {
      const i = selectors.indexOf(c.selector) + (code === 'BracketRight' ? 1 : -1)
      c.selector = selectors[i] ?? c.selector
    }
  }
  function update(v: number) {
    const pedal = (value: number, key: string) =>
      Math.max(0, Math.min(1, value + (held.has(key) ? 2 : -2) * dt))
    // S는 급브레이크가 되지 않는 깊이까지만, Z는 끝까지 밟는다. 거의 멈추면 비탈에서도 서도록 S를 더 깊게 한다.
    const depth = held.has('KeyZ') ? 1 : held.has('KeyS') ? (Math.abs(v) < 1.5 ? 0.45 : 0.25) : 0
    c.brake = touch.brake ?? Math.max(Math.min(depth, c.brake + 2 * dt), c.brake - 2 * dt)
    c.throttle = touch.throttle ?? pedal(c.throttle, 'KeyW')
    if (manual && !locked && touch.clutch === undefined)
      c.clutch = Math.max(0, Math.min(1, c.clutch + dt * (held.has('Space') ? 1 / 0.15 : -1 / 1.2)))
    const turn = Number(held.has('KeyD')) - Number(held.has('KeyA'))
    // 빠를수록 핸들이 무거워지고, 놓으면 더 힘차게 가운데로 돌아온다.
    const pace = Math.abs(v)
    if (turn) c.steer = Math.max(-1, Math.min(1, c.steer + (turn * dt) / (1 + 0.6 * Math.min(2, pace / 14) ** 2)))
    else if (!drag.wheel && Math.abs(v) * 3.6 >= 5)
      c.steer = Math.sign(c.steer) * Math.max(0, Math.abs(c.steer) - dt * (0.5 + pace * 0.025))
    tick++
    const g = c.gaze
    const side = held.has('ArrowLeft') ? 'left' : held.has('ArrowRight') ? 'right' : null
    const looking = side && (held.has('ShiftLeft') || held.has('ShiftRight'))
    g.mirror = mirror ?? (looking ? null : (side ?? (held.has('ArrowDown') ? 'room' : null)))
    if (looking) g.yaw = (side === 'left' ? -1 : 1) * 85
    if (looking || drag.look) returning = 18
    else if (returning > 0) {
      g.yaw *= 1 - 1 / returning
      g.pitch *= 1 - 1 / returning
      returning--
    }
    if (Math.abs(g.yaw) >= 40) checks.head[g.yaw < 0 ? 'left' : 'right'] = tick * dt
    if (g.mirror !== lastMirror) frames = 0
    lastMirror = g.mirror
    if (g.mirror && ++frames >= 18) checks.mirror[g.mirror] = tick * dt
  }
  let lastMirror: Mirror | null = null
  return {
    c,
    checks,
    drag,
    pedalTouch,
    lookMirror: (side: Mirror | null) => {
      mirror = side
    },
    press,
    update,
    get locked() {
      return locked
    },
    release: (code: string) => held.delete(code),
    clear: () => {
      held.clear()
      mirror = lastMirror = null
      frames = 0
      drag.look = drag.wheel = false
      c.gaze = { yaw: 0, pitch: 0, mirror: null }
      for (const key of ['brake', 'clutch', 'throttle'] as const) pedalTouch(key)
    },
  }
}
