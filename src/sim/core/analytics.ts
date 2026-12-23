import type { Incident } from '../judge/events'
import type { Sample } from './run'
import type { Track } from './track'

export interface RunPoint {
  t: number
  speed: number
  rpm: number
  throttle: number
  brake: number
}

export interface RunReport {
  maxSpeed: number
  avgSpeed: number
  laneScore: number
  avgOffset: number
  smoothScore: number
  engineScore: number
  series: RunPoint[]
  feedback: string[]
}

/** 저장된 주행 프레임(0.1초 간격)에서 속도·RPM 추이와 운전 습관 지표를 계산한다. */
export function analyzeRun(track: Track, frames: Sample[], events: Incident[] = []): RunReport {
  if (!frames.length) {
    return {
      maxSpeed: 0,
      avgSpeed: 0,
      laneScore: 100,
      avgOffset: 0,
      smoothScore: 100,
      engineScore: 100,
      series: [],
      feedback: ['주행 데이터가 짧아 상세 지표를 계산하지 않았어요.'],
    }
  }
  let maxSpeed = 0,
    movingSpeedSum = 0,
    movingCount = 0,
    offsetSum = 0,
    offsetCount = 0,
    harshCount = 0,
    engineFaults = 0
  const bay = track.data?.parking
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i],
      kmh = Math.abs(f.a.v) * 3.6
    if (kmh > maxSpeed) maxSpeed = kmh
    if (kmh > 1) {
      movingSpeedSum += kmh
      movingCount++
    }
    const pos = track.locate(f.a, f.s)
    const inPark = !track.city && bay && Math.abs(pos.s - bay.center) < bay.entry + bay.width / 2 + 2
    if (!inPark && kmh > 1) {
      // 도로주행은 1차로(0m) 또는 2차로(3.5m) 중 가까운 차로 중심과의 편차를 본다.
      const center = track.city ? (pos.d > 1.75 ? 3.5 : 0) : 0
      offsetSum += Math.min(2, Math.abs(pos.d - center))
      offsetCount++
    }
    if (i > 0) {
      const prev = frames[i - 1],
        dt = Math.max(0.05, f.t - prev.t),
        acc = Math.abs(f.a.v - prev.a.v) / dt,
        steerRate = Math.abs(f.c.steer - prev.c.steer) / dt
      if (acc > 2.8 || (kmh > 15 && steerRate > 1.6)) harshCount++
    }
    if (f.a.stalled || f.a.rpm >= 3900 || f.a.slip) engineFaults++
  }
  const avgSpeed = movingCount ? movingSpeedSum / movingCount : 0
  const avgOffset = offsetCount ? offsetSum / offsetCount : 0
  const laneScore = Math.round(Math.max(0, Math.min(100, 100 - avgOffset * 72)))
  const denom = Math.max(1, frames.length - 1)
  const smoothScore = Math.round(Math.max(0, Math.min(100, 100 - (harshCount / denom) * 260)))
  const engineScore = Math.round(Math.max(0, Math.min(100, 100 - (engineFaults / frames.length) * 240)))

  const step = Math.max(1, Math.ceil(frames.length / 84))
  const series: RunPoint[] = []
  for (let i = 0; i < frames.length; i += step) {
    const f = frames[i]
    series.push({
      t: f.t,
      speed: Math.round(Math.abs(f.a.v) * 36) / 10,
      rpm: Math.round(f.a.rpm),
      throttle: f.c.throttle,
      brake: f.c.brake,
    })
  }
  const last = frames.at(-1)!
  if (series.at(-1)?.t !== last.t) {
    series.push({
      t: last.t,
      speed: Math.round(Math.abs(last.a.v) * 36) / 10,
      rpm: Math.round(last.a.rpm),
      throttle: last.c.throttle,
      brake: last.c.brake,
    })
  }

  const feedback: string[] = []
  if (laneScore >= 88) feedback.push(`차로 중앙을 안정적으로 유지했어요 (평균 편차 ${(avgOffset * 100).toFixed(0)}cm).`)
  else feedback.push(`차로 중심에서 평균 ${(avgOffset * 100).toFixed(0)}cm 벗어났어요. 시선을 먼 차로 중앙에 두면 흔들림이 줄어요.`)
  if (smoothScore < 85) feedback.push('가감속이나 조향 변화가 다소 급했어요. 브레이크를 미리 조금씩 나눠 밟아 보세요.')
  else if (engineScore < 88) feedback.push('고회전이나 미끄러짐·시동 꺼짐이 있었어요. 반클러치 유지와 변속 시점을 점검해 보세요.')
  else if (!events.length) feedback.push('페달과 핸들 조작이 고르고 매끄러운 모범 주행이에요.')
  else feedback.push('전체 조작은 안정적이에요. 아래 감점 시점을 눌러 다시 보기로 실수 구간만 점검해 보세요.')

  return {
    maxSpeed: Math.round(maxSpeed * 10) / 10,
    avgSpeed: Math.round(avgSpeed * 10) / 10,
    laneScore,
    avgOffset: Math.round(avgOffset * 100) / 100,
    smoothScore,
    engineScore,
    series,
    feedback,
  }
}
