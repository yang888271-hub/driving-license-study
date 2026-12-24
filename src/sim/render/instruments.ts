// 계기판 중심은 정면에서 화면 높이의 82%에 있다. 좌표 단위는 화면 높이의 1%다.
export const interiorFov = 55
const focal = 50 / Math.tan((interiorFov * Math.PI) / 360)
const distance = 0.62
const rest = 32

export function instrumentPose(yaw: number, pitch: number, sway: number, lift: number) {
  const dy = (rest * distance) / focal + lift
  const depth = distance * Math.cos(yaw) - sway * Math.sin(yaw)
  const z = depth * Math.cos(pitch) - dy * Math.sin(pitch)
  if (z < 0.2 || Math.abs(yaw) > 1.28 || pitch > 0.5) return null
  return {
    x: ((-distance * Math.sin(yaw) - sway * Math.cos(yaw)) * focal) / z,
    y: ((dy * Math.cos(pitch) + depth * Math.sin(pitch)) * focal) / z - rest,
    scale: distance / z,
    skew: -yaw * 20,
  }
}
