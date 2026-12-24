import { examCar } from './examCar'
import { LICENSE } from '../../lib/exam'
import type { License } from '../../lib/types'
import { dt } from './loop'

export const selectors = ['P', 'R', 'N', 'D'] as const
type Gear = 'N' | 'R' | 1 | 2 | 3 | 4 | 5
export type Mirror = 'left' | 'right' | 'room'
export interface ControlState {
  steer: number
  brake: number
  throttle: number
  clutch: number
  gear: Gear
  selector: (typeof selectors)[number]
  parkingBrake: boolean
  ignition: 'off' | 'on' | 'start'
  blinker: 'off' | 'left' | 'right'
  hazard: boolean
  headlight: 'off' | 'low' | 'high'
  wiper: boolean
  doorClosed: boolean
  gaze: { yaw: number; pitch: number; mirror: Mirror | null }
  seatbelt: boolean
}

export function controls(): ControlState {
  return {
    steer: 0,
    brake: 0,
    throttle: 0,
    clutch: 0,
    gear: 'N',
    selector: 'P',
    parkingBrake: true,
    ignition: 'off',
    blinker: 'off',
    hazard: false,
    headlight: 'off',
    wiper: false,
    doorClosed: true,
    gaze: { yaw: 0, pitch: 0, mirror: null },
    seatbelt: false,
  }
}

export function vehicle(license: License, x = 0) {
  return {
    license,
    x,
    y: 0,
    yaw: 0,
    pitch: 0,
    v: 0,
    rpm: 0,
    stalled: false,
    slip: false,
    fuel: 0.6,
    heat: 0.5,
    base: examCar(license).base,
  }
}
export type Vehicle = ReturnType<typeof vehicle>
export type Height = (x: number, y: number) => number
export const hill: Height = (x) => 0.12 * Math.min(24, Math.max(0, x - 30))
const ratios = { N: 0, R: -15.5, 1: 16.8, 2: 9.2, 3: 5.6, 4: 3.9, 5: 3 }
const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const wheelRPM = (v: number, gear: Gear) => (v * ratios[gear] * 60) / (2 * Math.PI * 0.32)

export function shift(c: ControlState, gear: Gear) {
  if (c.gear !== gear && c.clutch < 0.9) return false
  c.gear = gear
  return true
}

/** 길과 차의 상태: 접지 한계(m/s²), 옆바람(m/s, +는 오른쪽으로), 빈 차 대비 무게, 바람 빠진 오른쪽 타이어 */
export type Condition = { grip: number; wind: number; mass: number; flat: boolean }
export const DRY: Condition = { grip: 10, wind: 0, mass: 1, flat: false }
/** 지금 속도에서 끝까지 밟았을 때의 정지거리. 알아차리고 밟기까지 1초를 더한다. */
export const stopping = (v: number, { grip, mass } = DRY) => v + (v * v) / (2 * Math.min(7 / mass, grip))

export function step(a: Vehicle, c: ControlState, height: Height, { grip, wind, mass, flat } = DRY) {
  const manual = LICENSE[a.license].manual
  const cos = Math.cos(a.yaw),
    sin = Math.sin(a.yaw)
  a.pitch = Math.atan2(height(a.x + a.base * cos, a.y + a.base * sin) - height(a.x, a.y), a.base)
  const startable = manual ? c.gear === 'N' || c.clutch >= 0.9 : ['P', 'N'].includes(c.selector)
  if (c.ignition === 'off') {
    a.rpm = 0
    a.stalled = false
  } else if (c.ignition === 'start' && startable && !a.rpm) {
    a.rpm = 800
    a.stalled = false
  }

  if (a.rpm && a.fuel <= 0) {
    a.rpm = 0
    a.stalled = true
  }
  let drive = 0
  if (a.rpm) {
    a.fuel -= a.rpm * dt * 2e-8
    a.heat += (0.5 + Math.max(0, a.rpm - 3800) * 0.0004 - a.heat) * (dt / 40)
    let target = 800 + 4000 * c.throttle
    if (manual && c.gear !== 'N') {
      // 마찰 구간에서는 전달 토크를 제한하고, 완전히 붙으면 바퀴와 회전수를 맞춘다.
      // 중앙부의 토크 변화를 완만하게 해 키보드로도 반클러치를 유지한다.
      const travel = 2 * clamp((0.65 - c.clutch) / 0.3) - 1
      const bite = (1 + travel ** 3) / 2
      const lock = clamp((0.35 - c.clutch) / 0.3)
      const ratio = ratios[c.gear]
      // 1단과 후진은 붙는 힘을 작게 해, 평소처럼 클러치를 놓은 출발이 급출발(3 m/s²)이 되지 않게 한다.
      const grip = Math.abs(ratio) > 12 ? 0.4 : 1.8
      const capacity = ((2.34 + c.throttle) * bite + grip * lock) * Math.abs(ratio / 16.8)
      const desired = target / wheelRPM(1, c.gear)
      drive = Math.max(-capacity, Math.min(capacity, (desired - a.v) * 5))
      target += lock * (wheelRPM(a.v, c.gear) - target)
    } else if (!manual && (c.selector === 'D' || c.selector === 'R')) {
      const dir = c.selector === 'R' ? -1 : 1
      const desired = 6 / 3.6 + 24 * c.throttle
      // 가속에서 발을 떼면 엔진 제동만 약하게 걸린다. 더 줄이려면 제동 페달을 밟아야 한다.
      drive = dir * Math.max(-1.2, Math.min(3.5, (desired - a.v * dir) * 1.3))
      target = 800 + 2400 * c.throttle + Math.abs(a.v) * 45
    }
    a.rpm = Math.min(4800, a.rpm + (target - a.rpm) * dt * 12)
    if (a.rpm < 450) {
      a.rpm = 0
      a.stalled = true
      drive = 0
    }
  }
  // 짐이 무거우면 힘이 모자라고, 미끄러운 길에서는 바퀴가 헛돈다.
  const spin = Math.abs(drive) / mass > grip
  drive = Math.max(-grip, Math.min(grip, drive / mass))
  const free = a.v + (drive - 9.81 * Math.sin(a.pitch) - 0.003 * a.v * Math.abs(a.v)) * dt
  const held = c.parkingBrake || (!manual && c.selector === 'P')
  const braking = held ? 10 : (8 * c.brake) / mass + (flat ? 0.2 : 0.08)
  const resistance = Math.min(braking, grip) * dt
  a.v = Math.sign(free) * Math.max(0, Math.abs(free) - resistance)
  a.x += a.v * cos * dt
  a.y += a.v * sin * dt
  // 접지 한계를 넘으면 핸들을 꺾은 만큼 돌지 못하고 바깥으로 밀린다.
  const turn = (a.v * Math.tan((c.steer * 35 * Math.PI) / 180)) / a.base,
    room = Math.sqrt(Math.max(0, grip ** 2 - Math.min(braking, grip * 0.9) ** 2)),
    most = Math.abs(a.v) > 2 ? Math.max(room, grip * 0.45) / Math.abs(a.v) : Infinity
  a.slip = spin || (Math.abs(a.v) > 2 && (Math.abs(turn) > most || braking > grip))
  // 옆바람은 키가 큰 트럭을 더 밀고, 바람 빠진 타이어 쪽으로 차가 쏠린다.
  const drift = a.v * (wind * examCar(a.license).wind + (flat ? 0.0006 : 0))
  a.yaw += (Math.max(-most, Math.min(most, turn)) + drift) * dt
}
