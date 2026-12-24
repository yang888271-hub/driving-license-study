import { skyline } from './skyline'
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
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
}

const mood = {
  clear: {
    sky: ['#084286', '#287ec4', '#91c6e9', '#fff2cf'],
    cloud: [250, 251, 253],
    cover: 1.12,
    hills: ['#a0b8ce', '#7f9eb2', '#557f92', '#345d68'],
    fog: 0xc6d5dd,
    glow: 90,
  },
  sunset: {
    sky: ['#192854', '#525889', '#f48a68', '#ffda91'],
    cloud: [248, 178, 136],
    cover: 1.01,
    hills: ['#9a727a', '#75586c', '#534157', '#382d3f'],
    fog: 0xffb07f,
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
  const octaves = [15, 31, 63, 126, 251, 490].map((size) => noise(size, random))
  const half = Math.floor(h / 2),
    pixels = ctx.getImageData(0, 0, w, half),
    sunX = weather === 'sunset' ? 2117 : 2710,
    sunY = weather === 'sunset' ? 406 : 54
  const dusk = weather === 'sunset'
  const clear = weather === 'clear'
  const saturate = (x: number) => Math.max(0, Math.min(1, x))
  // 구름층을 원근 투영한 다음, 빛이 닿는 쪽의 밀도 차로 가장자리와 그늘을 그린다.
  const density = new Float32Array(half * w)
  for (let y = 0; y < half; y++) {
    const z = y / half,
      depth = 0.14 / (1.31 - z)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = depth + 0.024 * octaves[0](u, depth + 0.23)
      let mass = 0,
        amp = 1
      for (const n of octaves) {
        mass += amp * n(u, v)
        amp *= 0.565
      }
      density[y * w + x] = mass
    }
  }
  for (let y = 0; y < half; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        j = i * 4,
        z = y / half
      const mass = density[i]
      const edge = mass - density[Math.max(0, y - Math.round(9 * k)) * w + ((x + Math.round(6 * k)) % w)]
      const optical = saturate((mass - look.cover) * 4.4)
      const alpha =
        optical * optical * (3 - 2 * optical) * (clear ? 0.95 : dusk ? 0.78 : 0.86) * saturate((1 - z) * 10)
      const dx = x / k - sunX,
        dy = y / k - sunY
      const radius = Math.hypot(dx, dy)
      const shine = look.glow * (Math.exp(-radius / 210) + 1.4 * Math.exp(-radius / 37))
      const light = saturate(0.8 + edge * 1.4 - (mass - look.cover) * 0.96)
      for (let c = 0; c < 3; c++) {
        const shade = clear ? [135, 163, 194][c] : dusk ? [78, 65, 96][c] : look.cloud[c] * 0.76
        const bright = dusk ? [255, 181, 124][c] : look.cloud[c]
        const cloud = shade + (bright - shade) * light
        const halo = shine * (dusk ? [1, 0.62, 0.28][c] : [1, 0.96, 0.82][c])
        pixels.data[j + c] = pixels.data[j + c] * (1 - alpha) + cloud * alpha + halo * (1 - alpha * 0.46)
      }
      if (weather === 'night' && random() > 0.9992 && alpha < 0.12)
        pixels.data.fill(165 + Math.floor(random() * 85), j, j + 3)
    }
  ctx.putImageData(pixels, 0, 0)
  if (look.glow) {
    const glow = ctx.createRadialGradient(sunX * k, sunY * k, 0, sunX * k, sunY * k, 64 * k)
    glow.addColorStop(0, '#fffff6')
    glow.addColorStop(0.14, '#ffffed')
    glow.addColorStop(0.17, '#ffda8baa')
    glow.addColorStop(1, '#ff934300')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, half)
  }
  const haze = '#' + new T.Color(look.fog).getHexString()
  // 원경 산의 능선과 계곡에 다른 색을 주고 아래로 갈수록 대기색으로 녹인다.
  const top = Math.floor(332 * k),
    band = ctx.getImageData(0, top, w, half - top + 1)
  for (const [layer, color] of look.hills.entries()) {
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
    const air = [1, 3, 5].map((i) => parseInt(haze.slice(i, i + 2), 16))
    const ridge = new Float32Array(w)
    for (let x = 0; x < w; x++) {
      let y = 440 + layer * 19,
        amp = 100
      const u = x / w
      for (const n of octaves) {
        y += (n(u, 0.14 * layer + 0.07) - 0.5) * amp
        amp *= 0.51
      }
      ridge[x] = y - random() * (layer * 1.3)
    }
    for (let x = 0; x < w; x++) {
      const slope = ((ridge[(x + 12) % w] - ridge[(w + x - 12) % w]) * k) / 24
      const base = ridge[x]
      for (let y = Math.max(top, Math.floor(base * k)); y <= half; y++) {
        const height = y / k - base,
          u = x / w,
          v = 0.1 * layer + y / k / 1600
        const valley = octaves[2](u + height * 0.00021, v) - 0.5
        const rocks = octaves[4](1 + u + valley * 0.008, v * 2) - 0.5
        const scatter = saturate(height / 130) * 0.57
        const shade =
          (slope * 0.14 + valley * 0.21 + rocks * 0.13 + (random() - 0.5) * 0.086) * (weather === 'fog' ? 0 : 1)
        const halo = dusk ? Math.exp(-Math.abs(x / k - sunX) / 180) * (1 - layer * 0.19) : 0
        for (let c = 0; c < 3; c++) {
          band.data[((y - top) * w + x) * 4 + c] =
            rgb[c] * (1 + shade) * (1 - scatter) + air[c] * scatter + halo * [102, 47, 14][c]
        }
      }
    }
  }
  ctx.putImageData(band, 0, top)
  skyline(ctx,k,weather,haze,randomSource(511))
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
    new T.CylinderGeometry(218, 218, 342.44, 128, 1, true),
    new T.MeshBasicMaterial({ map: texture, side: T.BackSide, toneMapped: false, fog: false, depthWrite: false }),
  )
  sky.renderOrder = -1
  return sky
}
