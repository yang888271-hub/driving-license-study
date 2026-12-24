import { LICENSE } from '../../lib/exam'
import type { ControlState, Vehicle } from './vehicle'
export function tutorial() {
  let stage = 0,
    still = 0,
    turn = 0,
    signal = false
  return {
    get stage() {
      return stage
    },
    advance(a: Vehicle, c: ControlState) {
      const manual = LICENSE[a.license].manual
      if (stage === 0 && c.seatbelt) stage++
      else if (stage === 1 && a.rpm && c.seatbelt) stage++
      else if (
        stage === 2 &&
        a.v > 0.35 &&
        a.rpm &&
        c.seatbelt &&
        !c.parkingBrake &&
        (manual ? c.gear === 1 : c.selector === 'D')
      )
        stage++
      else if (stage === 3) {
        still = Math.abs(a.v) < 0.1 && c.brake > 0.1 && a.rpm && (!manual || c.clutch > 0.85) ? still + 1 : 0
        if (still >= 12) {
          stage++
          turn = c.steer
        }
      } else if (stage === 4 && Math.abs(c.steer - turn) > 0.12) {
        stage++
        signal = c.blinker === 'off'
      } else if (stage === 5) {
        if (c.blinker === 'off') signal = true
        else if (signal) stage++
      }
    },
  }
}
export function instruction(a: Vehicle, c: ControlState, stage: number, locked: boolean) {
  const manual = LICENSE[a.license].manual
  if (stage === 6) return '조작 익히기 완료! 자유롭게 연습하세요.'
  if (stage === 4) return '핸들을 돌리세요 · A / D'
  if (stage === 5) return c.blinker === 'off' ? '방향지시등을 켜세요 · Q / E' : '방향지시등을 껐다 켜세요'
  if (!c.seatbelt) return '장치에서 안전띠를 매세요 · B'
  if (!a.rpm) return a.stalled ? '시동 꺼짐 · 클러치를 밟고 다시 시동을 거세요' : '장치에서 시동을 거세요 · I'
  if (stage === 3) return manual ? '클러치와 제동을 함께 밟아 정지하세요' : '제동을 밟아 정지하세요'
  if (manual && (c.gear === 'N' || (stage === 2 && c.gear !== 1)))
    return '클러치를 끝까지 밟고 기어 1단 · Space + 1'
  if (!manual && (c.selector === 'N' || c.selector === 'P' || (stage === 2 && c.selector !== 'D')))
    return '제동을 밟고 기어 D를 선택하세요 · S + ]'
  if (c.parkingBrake && manual && a.pitch > 0.05 && (c.clutch < 0.45 || c.clutch > 0.55))
    return '클러치 45~55% 유지 · C 고정'
  if (c.parkingBrake) return '장치에서 주차브레이크를 푸세요 · P'
  if (locked) return 'C로 고정을 풀고 가속하세요'
  if (manual && c.clutch > 0.35) return '클러치를 천천히 놓으세요'
  if (a.v < -0.1 && c.gear !== 'R' && c.selector !== 'R') return '뒤로 밀려요 · 제동을 밟으세요'
  if (stage === 2) return '가속을 살짝 밟으세요 · W'
  return manual ? '정지할 때 클러치와 제동을 함께 밟으세요' : '가속 W · 제동 S'
}
