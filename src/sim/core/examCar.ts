import type { License } from '../../lib/types'

// 보통면허의 대표 시험차. 수치는 주행 모델에서 쓰는 근삿값이며 특정 제조사의 제원이 아니다.
export const examCars = [
  {
    name: '1톤 화물차',
    category: '1종 보통',
    sedan: false,
    manual: '1m',
    auto: '1a',
    base: 2.64,
    front: 1.2,
    rear: 0.91,
    width: 1.74,
    wind: 0.00013,
  },
  {
    name: '승용차',
    category: '2종 보통',
    sedan: true,
    manual: '2m',
    auto: '2a',
    base: 2.6,
    front: 0.9,
    rear: 0.9,
    width: 1.75,
    wind: 0.0001,
  },
] as const

export function examCar(license: License) {
  return license === '2m' || license === '2a' ? examCars[1] : examCars[0]
}

// 학과 시험 설정은 유지하고 이 탭의 시뮬레이션 선택만 기억한다.
export function lastExamCar(fallback: License) {
  try {
    const saved = sessionStorage.getItem('sim.car.' + fallback)
    for (const car of examCars) {
      if (saved === car.manual || saved === car.auto) return saved
    }
  } catch {
    /* 저장소가 막혀 있어도 기본 면허로 시작한다. */
  }
  return fallback
}

export function rememberExamCar(fallback: License, license: License) {
  try {
    sessionStorage.setItem('sim.car.' + fallback, license)
  } catch {
    /* 현재 화면 선택은 유지한다. */
  }
}
