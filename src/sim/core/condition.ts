import { rng, type Config, type Track, type Weather } from './track'
import { DRY, type Condition } from './vehicle'

// 타이어가 버티는 한계(m/s²). 마른 길은 페달이 내는 힘보다 크다. 실제 차를 잰 값이 아니라 앱에서 정한 값이다.
export const GRIP: Record<Weather, number> = {
  clear: DRY.grip,
  sunset: DRY.grip,
  night: DRY.grip,
  fog: DRY.grip,
  rain: 4.8,
  snow: 2.9,
}
export const ICE = 1.5
// 날씨가 나쁠 때 줄여야 하는 속도의 비율(도로교통법 시행규칙 제19조: 젖은 길 20%, 결빙·짙은 안개 50% 감속)
export const PACE: Record<Weather, number> = { clear: 1, sunset: 1, night: 1, rain: 0.8, snow: 0.5, fog: 0.5 }
export const icy = (cfg: Config, track: Track, s: number) =>
  cfg.weather === 'snow' && !!track.ice?.some(([from, to]) => s >= from && s <= to)

export function condition(cfg: Config, track: Track, s = 0, t = 0): Condition {
  const base = icy(cfg, track, s) ? ICE : GRIP[cfg.weather ?? 'clear']
  let wind = 0
  if (cfg.wind) {
    // 한쪽에서 불다 말다 하는 돌풍(m/s). 같은 주행 번호면 같은 바람이 분다.
    const phase = rng(cfg.seed)() * 6.28
    const gust = 0.6 * Math.sin(t * 0.35 + phase) + 0.4 * Math.sin(t * 1.1 + phase * 2)
    wind = (cfg.seed % 2 ? 1 : -1) * 12 * Math.max(0, gust)
  }
  return { grip: base * (cfg.flat ? 0.85 : 1), wind, mass: cfg.load ? 1.28 : 1, flat: !!cfg.flat }
}
