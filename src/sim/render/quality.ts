export function quality() {
  let start = 0,
    previous = 0,
    count = 0,
    level = 0
  return (now: number) => {
    if (!start || now - previous > 1000) {
      start = now
      count = 0
    }
    previous = now
    count++
    if (now - start >= 2000) {
      const fps = (count * 1000) / (now - start)
      if (fps < 28) level = Math.min(3, level + 1)
      count = 0
      start = now
      return { fps, level }
    }
  }
}
