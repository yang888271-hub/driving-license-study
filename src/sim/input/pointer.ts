import type { keyboard } from './keyboard'
import type { Mirror } from '../core/vehicle'

export function pointers(
  host: HTMLElement,
  get: () => ReturnType<typeof keyboard>,
  zoom: (side: Mirror) => void,
  active: () => boolean,
) {
  const sessions = new Map<
    number,
    { el: HTMLElement; move: (e: PointerEvent) => void; end: (tap: boolean) => void }
  >()
  const abort = new AbortController()
  const options = { signal: abort.signal }
  host.addEventListener(
    'pointerdown',
    (e) => {
      if (!active() || e.button !== 0) return
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-input]')
      if (!el || Array.from(sessions.values()).some((s) => s.el === el)) return
      const k = get(),
        mode = el.dataset.input!
      const rect = el.getBoundingClientRect()
      const rotated = host.classList.contains('rotated')
      const point = (ev: PointerEvent) =>
        rotated
          ? [ev.clientY - rect.top, rect.right - ev.clientX]
          : [ev.clientX - rect.left, ev.clientY - rect.top]
      const [x, y] = point(e)
      const start = performance.now()
      let move: (ev: PointerEvent) => void = () => {}
      let end: (tap: boolean) => void = () => {}
      if (mode === 'clutch' || mode === 'brake' || mode === 'throttle') {
        move = (ev) => k.pedalTouch(mode, 1 - point(ev)[1] / el.offsetHeight)
        end = () => k.pedalTouch(mode)
      } else if (mode === 'wheel') {
        const angle = (px: number, py: number) =>
          Math.atan2(py - el.offsetHeight / 2, px - el.offsetWidth / 2)
        let prev = angle(x, y)
        k.drag.wheel = true
        move = (ev) => {
          const [px, py] = point(ev)
          const next = angle(px, py),
            delta = next - prev
          prev = next
          const turns = host.dataset.fast === 'true' ? 1 : 3
          k.c.steer = Math.min(
            1,
            Math.max(-1, k.c.steer + Math.atan2(Math.sin(delta), Math.cos(delta)) / (Math.PI * turns)),
          )
        }
        end = () => {
          k.drag.wheel = false
        }
      } else if (mode === 'view') {
        const mouse = e.pointerType === 'mouse' && host.dataset.mouse === 'true'
        const steer = k.c.steer
        const prop = mouse ? 'wheel' : 'look'
        k.drag[prop] = true
        move = (ev) => {
          const [px, py] = point(ev)
          if (mouse) k.c.steer = Math.max(-1, Math.min(1, steer + (px - x) / 220))
          else {
            k.c.gaze.yaw = Math.max(-110, Math.min(110, ((px - x) * 330) / el.offsetWidth))
            k.c.gaze.pitch = Math.max(-30, Math.min(30, ((y - py) * 120) / el.offsetHeight))
          }
        }
        end = () => {
          k.drag[prop] = false
        }
      } else {
        const side = mode as Mirror
        k.lookMirror(side)
        end = (tap) => {
          k.lookMirror(null)
          if (tap && performance.now() - start < 300) zoom(side)
        }
      }
      el.setPointerCapture(e.pointerId)
      sessions.set(e.pointerId, { el, move, end })
      move(e)
    },
    options,
  )
  host.addEventListener('pointermove', (e) => sessions.get(e.pointerId)?.move(e), options)
  function release(e: PointerEvent) {
    sessions.get(e.pointerId)?.end(e.type === 'pointerup')
    sessions.delete(e.pointerId)
  }
  host.addEventListener('pointerup', release, options)
  host.addEventListener('pointercancel', release, options)
  host.addEventListener('lostpointercapture', release, options)
  return { clear: () => sessions.clear(), dispose: () => abort.abort() }
}
