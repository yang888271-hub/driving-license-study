import type { Weather } from '../core/track'

// 원통형 하늘의 4096 × 1024 좌표계. 방향에 따라 다른 도심이 보인다.
export function skyline(
  ctx: CanvasRenderingContext2D,
  scale: number,
  weather: Weather,
  haze: string,
  random: () => number,
) {
  if (weather === 'fog') return
  const night = weather === 'night',
    dusk = weather === 'sunset',
    lit = night || dusk
  const dark = night ? '#101829' : dusk ? '#48435a' : '#58718a'
  const sun = night ? '#273651' : dusk ? '#f6ad76' : '#c5daeb'
  const glass = night ? '#18273f' : dusk ? '#906877' : '#829eb7'
  ctx.save()
  ctx.scale(scale, scale)
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const line = (x: number, y: number, a: number, b: number, width: number, c: string) => {
    ctx.strokeStyle = c
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(a, b)
    ctx.stroke()
  }
  function deck(x: number, y: number, w: number, h: number, c: string) {
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    ctx.fillStyle = c
    ctx.fill()
  }
  function needle(x: number, y: number) {
    for (const s of [-1, 1]) {
      line(x + 13 * s, 512, x + 2 * s, y + 39, 3, dark)
      line(x + 2 * s, y + 39, x + 8 * s, y, 2.6, dark)
      line(x + 12 * s, 512, x + 1 * s, y + 39, 1, sun)
    }
    rect(x - 2, y - 32, 4, 540 - y, glass)
    rect(x - 0.65, y - 52, 1.3, 40, dark)
    deck(x, y - 52, 1, 1.3, '#ff7651')
    deck(x, y + 6, 10, 4, dark)
    rect(x - 14, y - 4, 28, 9, dark)
    deck(x, y + 2, 17, 2, sun)
    for (let i = -12; i < 14; i += 3) rect(x + i, y - 3, 2, 4, lit ? '#ffd793' : glass)
    deck(x, y - 5, 21, 2, dark)
    deck(x, y - 7, 17, 2, sun)
    deck(x, y - 9, 9, 3, glass)
    rect(x - 4, y - 16, 8, 7, dark)
  }
  for (const [id, center] of [90, 1010, 2048, 3060, 3700].entries()) {
    for (let layer = 0; layer < 2; layer++) {
      ctx.globalAlpha = layer ? 0.91 : 0.68
      for (let x = center - 225; x < center + 215;) {
        if (x < 0) {
          x = 0
          continue
        }
        const w = 8 + random() * 21
        const height = (15 + random() ** 2 * (layer ? 39 : 96)) * (1 - (0.65 * Math.abs(x - center)) / 230)
        const y = 512 - height
        rect(x, y, w, height, dark)
        rect(x, y, w * 0.64, height, glass)
        rect(x, y, 1.4, height, sun)
        rect(x + w * 0.18, y - 4, w * 0.45, 4, dark)
        if (random() < 0.35) rect(x + w * 0.35, y - 12, 1, 12, dark)
        for (let j = y + 2; j < 510; j += 3.6) {
          rect(x + 1, j, w - 1, 0.8, '#131a343d')
          if (lit)
            for (let i = x + 2; i < x + w - 1; i += 3)
              if (random() < 0.27) rect(i, j, 1.8, 1.2, random() < 0.8 ? '#ffcf8c' : '#bddfff')
        }
        x += w + random() * 7
      }
      if (layer === 0) {
        if (id === 2 || id === 4) needle(center + 31, 387)
        else
          for (const sign of [-1, 1]) {
            const x = center + sign * 26
            for (let j = 0; j < 5; j++) {
              const y = 414 - j * 12
              rect(x - 14 + 2 * j, y, 28 - j * 4, 15, dark)
              rect(x - 13 + 2 * j, y, 16 - j * 2, 15, glass)
              rect(x - 14 + 2 * j, y, 28 - j * 4, 1.5, sun)
            }
            rect(x - 14, 428, 28, 84, dark)
            for (let j = -11; j < 12; j += 4) rect(x + j, 422, 1, 90, glass)
            rect(x - 1, 347, 2, 19, sun)
          }
      }
    }
  }
  ctx.globalAlpha = 1
  const air = ctx.createLinearGradient(0, 332, 0, 513)
  air.addColorStop(0, haze + '00')
  air.addColorStop(0.18, haze + (weather === 'snow' || weather === 'rain' ? 'bc' : '22'))
  air.addColorStop(0.65, haze + (weather === 'snow' || weather === 'rain' ? 'da' : '58'))
  air.addColorStop(1, haze)
  ctx.fillStyle = air
  ctx.fillRect(0, 332, 4096, 181)
  ctx.restore()
}
