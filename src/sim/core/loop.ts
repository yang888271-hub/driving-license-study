export const dt = 1 / 60

export function fixedLoop(step: () => void) {
  let ticks = 0
  return (seconds: number) => {
    ticks += seconds * 60
    const due = Math.floor(ticks + 1e-9)
    ticks -= due
    for (let i = 0; i < Math.min(due, 5); i++) step()
  }
}
