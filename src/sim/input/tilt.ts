export async function allowTilt() {
  if (!window.DeviceOrientationEvent) return false
  const api = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<string>
  }
  try {
    return !api.requestPermission || (await api.requestPermission()) === 'granted'
  } catch {
    return false
  }
}

export function tiltSensor(host: HTMLElement) {
  let neutral: number | undefined
  let value: number | undefined
  let orientation: number | undefined
  function sample(e: DeviceOrientationEvent) {
    if (e.beta === null || e.gamma === null) return
    const angle = host.classList.contains('rotated')
      ? 90
      : (screen.orientation?.angle ?? window.orientation ?? 0)
    if (angle !== orientation) {
      neutral = undefined
      orientation = angle
    }
    const raw = angle === 90 ? e.beta : angle === 270 || angle === -90 ? -e.beta : e.gamma
    neutral ??= raw
    const delta = raw - neutral
    value = Math.sign(delta) * Math.min(1, Math.max(0, Math.abs(delta) - 2) / 30)
  }
  window.addEventListener('deviceorientation', sample)
  return { get: () => value, dispose: () => window.removeEventListener('deviceorientation', sample) }
}
