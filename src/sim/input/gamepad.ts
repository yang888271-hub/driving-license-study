import type { ControlState } from '../core/vehicle'
export const axes = ['steer', 'throttle', 'brake', 'clutch'] as const
export type Binding = { index: number; rest: number; full: number }
export type Pad = { id: string; bindings: Binding[] }
export function sample(pad: Gamepad) {
  return [...pad.axes, ...pad.buttons.map((b) => b.value)]
}
export function detect(rest: number[], values: number[]) {
  const index = rest.reduce(
    (best, v, i) => (Math.abs(values[i] - v) > Math.abs(values[best] - rest[best]) ? i : best),
    0,
  )
  if (Math.abs(values[index] - rest[index]) >= 0.45) return { index, rest: rest[index], full: values[index] }
}
export function normalize(b: Binding, value: number, signed: boolean) {
  const raw = (value - b.rest) / (b.full - b.rest)
  if (!Number.isFinite(raw) || Math.abs(raw) < 0.045) return 0
  return Math.max(signed ? -1 : 0, Math.min(1, raw))
}
export function loadPad(): Pad | null {
  try {
    return JSON.parse(localStorage.getItem('sim.pad') || 'null')
  } catch {
    return null
  }
}
export function readPad(pad: Pad | null, c: ControlState, manual: boolean) {
  if (!pad || !navigator.getGamepads) return
  const connected = Array.from(navigator.getGamepads()).find((p) => p?.id === pad.id)
  if (!connected) return
  const inputs = sample(connected)
  pad.bindings.forEach((b, i) => {
    const key = axes[i]
    if (key !== 'clutch' || manual) c[key] = normalize(b, inputs[b.index], key === 'steer')
  })
}
