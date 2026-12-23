import * as T from 'three'
import type { Weather } from '../core/track'

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// 타일 경계가 이어지는 다중 해상도 노이즈.
export function noise(size: number, random: () => number) {
  const data = Float32Array.from({ length: size * size }, random)
  const at = (x: number, y: number) => data[(y % size) * size + (x % size)]
  const smooth = (x: number) => x * x * (3 - 2 * x)
  return (u: number, v: number) => {
    const x = u * size,
      y = v * size,
      i = Math.floor(x),
      j = Math.floor(y)
    const a = smooth(x - i),
      b = smooth(y - j)
    return (
      (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    )
  }
}


const mood = {
  clear: {
    sky: ['#2f6fb4', '#6ea6d8', '#bcd6e8', '#dfe8ea'],
    cloud: [250, 251, 253],
    cover: 1.16,
    hills: ['#a9b6c0', '#8d9ca4', '#76877f', '#5d7058'],
    fog: 0xc6d5dd,
    glow: 90,
  },
  sunset: {
    sky: ['#1e2b4e', '#6d4b6e', '#d66e4e', '#f7b46a'],
    cloud: [248, 178, 136],
    cover: 1.08,
    hills: ['#9a727a', '#75586c', '#534157', '#382d3f'],
    fog: 0xd29a7c,
    glow: 155,
  },
  rain: {
    sky: ['#6d7a85', '#8a959d', '#a3acb2', '#b0b7bb'],
    cloud: [148, 156, 163],
    cover: 0.72,
    hills: ['#98a3a9', '#84919a', '#6d7c80', '#59686a'],
    fog: 0x9ba6ad,
    glow: 0,
  },
  snow: {
    sky: ['#9ea8b1', '#b3bbc2', '#c5cbd0', '#d2d6d9'],
    cloud: [214, 219, 224],
    cover: 0.8,
    hills: ['#cdd3d8', '#c2c9ce', '#b3bcc1', '#a3adb1'],
    fog: 0xcfd4d8,
    glow: 0,
  },
  fog: {
    sky: ['#b9bfc3', '#bcc2c5', '#bfc4c7', '#c1c6c8'],
    cloud: [193, 198, 200],
    cover: 3,
    hills: ['#c1c6c8', '#c1c6c8', '#c1c6c8', '#c1c6c8'],
    fog: 0xc1c6c8,
    glow: 0,
  },
  night: {
    sky: ['#050912', '#0a1120', '#141d30', '#2a3144'],
    cloud: [30, 36, 52],
    cover: 1.25,
    hills: ['#161d2b', '#111826', '#0c121d', '#080d15'],
    fog: 0x111826,
    glow: 0,
  },
}
export const fogColor = (weather: Weather) => mood[weather].fog

export function panorama(weather: Weather, mobile: boolean) {
  const look = mood[weather],
    random = randomSource(739)
  const w = mobile ? 2048 : 4096,
    h = w / 4,
    k = h / 1024
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, 512 * k)
  look.sky.forEach((c, i) => gradient.addColorStop([0, 0.45, 0.82, 1][i], c))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  const octaves = [10, 21, 43, 88, 180, 370].map((size) => noise(size, random))
  const half = Math.floor(h / 2),
    pixels = ctx.getImageData(0, 0, w, half),
    sunX = weather === 'sunset' ? 1480 : 2510,
    sunY = weather === 'sunset' ? 426 : 235
  for (let y = 0; y < half; y++) {
    // 지평선에 가까울수록 구름이 얇고 납작하게 겹쳐 보인다.
    const lift = 1 - y / half,
      stretch = 0.35 + 0.65 * lift
    for (let x = 0; x < w; x++) {
      let density = 0,
        upper = 0
      for (let i = 0; i < octaves.length; i++) {
        const weight = 0.55 ** i
        density += octaves[i](x / w, ((y / half) * 0.36) / stretch) * weight
        upper += octaves[i](x / w, ((Math.max(0, y - 3) / half) * 0.36) / stretch) * weight
      }
      const alpha = T.MathUtils.clamp((density - look.cover) * 2.6, 0, 1) * (0.35 + 0.6 * lift)
      // 구름 위쪽 가장자리는 햇빛을 받아 밝고 아래쪽은 그림자가 진다.
      const rim = T.MathUtils.clamp((density - upper) * 1.8, -0.1, 0.16)
      const shade = 1 - T.MathUtils.clamp((density - look.cover - 0.2) * 0.58, 0, 0.26) + rim
      const dist2 = (x / k - sunX) ** 2 + (y / k - sunY) ** 2
      const glow =
        look.glow * (Math.exp(-dist2 / 68000) * 0.85 + Math.exp(-dist2 / 4200) * 1.35)
      const j = (y * w + x) * 4
      for (let c = 0; c < 3; c++)
        pixels.data[j + c] = Math.min(
          255,
          pixels.data[j + c] + alpha * (look.cloud[c] * shade - pixels.data[j + c]) + glow * (1 - (weather === 'sunset' ? 0.34 : 0.22) * c),
        )
      if (weather === 'night' && random() > 0.9992 && alpha < 0.12)
        pixels.data.fill(165 + Math.floor(random() * 85), j, j + 3)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  if (look.glow > 0) {
    const disc = ctx.createRadialGradient(sunX * k, sunY * k, 4 * k, sunX * k, sunY * k, (weather === 'sunset' ? 78 : 48) * k)
    disc.addColorStop(0, weather === 'sunset' ? 'rgba(255,244,214,.96)' : 'rgba(255,253,245,.92)')
    disc.addColorStop(0.28, weather === 'sunset' ? 'rgba(255,176,96,.55)' : 'rgba(255,242,210,.38)')
    disc.addColorStop(1, 'rgba(255,160,90,0)')
    ctx.fillStyle = disc
    ctx.fillRect(0, 0, w, half)
  }
  const haze = '#' + new T.Color(look.fog).getHexString()
  for (const [layer, color] of look.hills.entries()) {
    const base = (428 + layer * 22) * k
    const fade = ctx.createLinearGradient(0, base - 44 * k, 0, 516 * k)
    fade.addColorStop(0, color)
    fade.addColorStop(0.78, color)
    fade.addColorStop(1, haze)
    ctx.fillStyle = fade
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let i = 0; i <= w; i++) {
      let y = base
      octaves.forEach((n, j) => {
        y += (n(i / w, layer * 0.21 + 0.03) - 0.5) * 122 * k * 0.5 ** j
      })
      // 가까운 산은 나무 윤곽이 보이게
      ctx.lineTo(i, y - (layer > 1 ? random() * 3.2 * k : 0))
    }
    ctx.lineTo(w, h)
    ctx.fill()
  }
  if (weather === 'night' || weather === 'sunset') {
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle =
        weather === 'night'
          ? `rgba(${220 + random() * 35},${185 + random() * 50},${120 + random() * 90},${0.35 + random() * 0.5})`
          : `rgba(255,214,150,${0.2 + random() * 0.35})`
      ctx.fillRect(random() * w, (496 + random() * 16) * k, (1.2 + random() * 3) * k, (1 + random() * 2) * k)
    }
  }
  ctx.fillStyle = haze
  ctx.fillRect(0, 513 * k, w, h)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = T.RepeatWrapping
  const sky = new T.Mesh(
    new T.CylinderGeometry(400, 400, 628, 96, 1, true),
    new T.MeshBasicMaterial({ map: texture, side: T.BackSide, fog: false, depthWrite: false }),
  )
  sky.renderOrder = -1
  return sky
}
