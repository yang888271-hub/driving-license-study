import type { ControlState } from '../core/vehicle'

// 실제 제조사별 세부 사양 대신 두 차체의 대표적인 착좌 자세와 조작계를 모델링한다.
// 운전자 눈 기준 m, 오른쪽 +X, 위 +Y, 앞 -Z.
export function cockpitLayout(sedan: boolean) {
  return sedan
    ? {
        eye: 1.38,
        setback: 0.65,
        down: 0.058,
        wheelRadius: 0.174,
        wheelDepth: 0.471,
        wheelDrop: 0.244,
        tilt: -0.14,
        lever: [0.335, -0.465, -0.378] as const,
        leverLength: 0.125,
        glance: [0.63, -0.52] as const,
      }
    : {
        eye: 1.78,
        setback: 0.12,
        down: 0.101,
        wheelRadius: 0.207,
        wheelDepth: 0.478,
        wheelDrop: 0.273,
        tilt: -0.39,
        lever: [0.328, -0.309, -0.566] as const,
        leverLength: 0.111,
        glance: [0.47, -0.34] as const,
      }
}

export function shiftSlot(manual: boolean, c: Pick<ControlState, 'gear' | 'selector'>) {
  if (!manual) return { across: 0, forward: { P: 1, R: 1 / 3, N: -1 / 3, D: -1 }[c.selector] }
  if (c.gear === 'N') return { across: 0, forward: 0 }
  const index = c.gear === 'R' ? 5 : c.gear - 1
  return { across: Math.floor(index / 2) - 1, forward: index % 2 ? -1 : 1 }
}
