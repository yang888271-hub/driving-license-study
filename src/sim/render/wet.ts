/** 앞유리의 물방울과 와이퍼. 와이퍼가 지나간 자리의 물방울을 지운다. */
export function windshield(glass: HTMLElement, snow = false) {
  const canvas = glass.querySelector('canvas'),
    ctx = canvas?.getContext('2d') ?? null
  const arms = [...glass.querySelectorAll<HTMLElement>('i')]
  let swing = 0,
    angle = 0
  const drop = document.createElement('canvas')
  drop.width = drop.height = 24
  const d = drop.getContext('2d')!
  const body = snow ? d.createRadialGradient(12, 12, 1, 12, 12, 11) : d.createRadialGradient(12, 9, 1, 12, 12, 11)
  const stops: [number, string][] = snow
    ? [
        [0, 'rgba(248,251,255,.95)'],
        [0.6, 'rgba(240,246,252,.7)'],
        [1, 'rgba(240,246,252,0)'],
      ]
    : [
        [0, 'rgba(240,247,252,.1)'],
        [0.7, 'rgba(200,214,224,.32)'],
        [0.9, 'rgba(50,64,76,.42)'],
        [1, 'rgba(50,64,76,0)'],
      ]
  for (const [at, color] of stops) body.addColorStop(at, color)
  d.fillStyle = body
  d.fillRect(0, 0, 24, 24)
  d.fillStyle = 'rgba(255,255,255,.75)'
  d.beginPath()
  d.ellipse(8.5, 7.5, 2.4, 1.6, -0.6, 0, 7)
  d.fill()
  return {
    /** 지금까지 움직인 왕복 횟수를 돌려준다. */
    frame(dt: number, wiping: boolean, speed: number, mirrors: Iterable<HTMLElement>) {
      const parked = Math.floor(swing) === swing
      if (wiping || !parked) {
        const next = swing + dt / 1.5
        swing = !wiping && Math.floor(next) > Math.floor(swing) ? Math.floor(next) : next
      }
      const before = angle
      angle = (1 - Math.cos(swing * Math.PI * 2)) / 2
      for (const arm of arms) arm.style.transform = `rotate(${-4 - 96 * angle}deg)`
      if (!canvas || !ctx) return swing
      const w = glass.clientWidth,
        h = glass.clientHeight,
        k = Math.min(1, 960 / w)
      if (canvas.width !== Math.round(w * k)) {
        canvas.width = Math.round(w * k)
        canvas.height = Math.round(h * k)
      }
      ctx.setTransform(k, 0, 0, k, 0, 0)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0,0,0,.012)'
      if (Math.random() < 0.4) ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'source-over'
      const n = (w / 1280) * (60 + speed * 5) * dt * 4
      for (let i = 0; i < n || Math.random() < n - i; i++) {
        const size = 3 + Math.random() ** 3 * 13
        ctx.globalAlpha = 0.45 + Math.random() * 0.45
        ctx.drawImage(drop, Math.random() * w, Math.random() * h, size * 0.9, size * (1 + Math.random() * 0.35))
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = '#000'
      if (before !== angle)
        for (const arm of arms) {
          const a0 = (-4 - 96 * Math.min(before, angle)) * (Math.PI / 180),
            a1 = (-4 - 96 * Math.max(before, angle)) * (Math.PI / 180)
          ctx.beginPath()
          ctx.moveTo(arm.offsetLeft, h)
          ctx.arc(arm.offsetLeft, h, arm.offsetWidth, a0 + 0.02, a1 - 0.02, true)
          ctx.fill()
        }
      // 거울은 차 안쪽에 있으므로 물방울이 덮지 않는다.
      for (const m of mirrors) ctx.clearRect(m.offsetLeft, m.offsetTop, m.offsetWidth, m.offsetHeight)
      ctx.globalCompositeOperation = 'source-over'
      return swing
    },
  }
}
