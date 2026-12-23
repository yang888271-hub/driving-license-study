import * as T from 'three'

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// 타일 경계가 이어지는 다중 해상도 노이즈.
function noise(size: number, random: () => number) {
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

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return { ctx, texture }
}

export function terrainMap(road: boolean) {
  const random = randomSource(road ? 71 : 43)
  const { ctx, texture } = surface(512, 512)
  const image = ctx.createImageData(512, 512)
  const broad = noise(6, random),
    fine = noise(53, random)
  for (let i = 0; i < 512 * 512; i++) {
    const u = (i % 512) / 512,
      v = Math.floor(i / 512) / 512
    const n = (random() - 0.5) * (road ? 57 : 80) + (broad(u, v) - 0.5) * 22 + (fine(u, v) - 0.5) * 24
    const rut = Math.cos((u - 0.5) * Math.PI * 8)
    const tone = road ? 84 + n - 5 * rut : 125 + n
    image.data.set(
      road ? [tone - 4, tone, tone + 5, 255] : [tone * 0.86, tone * 1.19, tone * 0.46, 255],
      i * 4,
    )
  }
  ctx.putImageData(image, 0, 0)
  texture.anisotropy = 8
  return texture
}

export function panorama() {
  const random = randomSource(739)
  const w = 4096,
    h = 1024
  const { ctx, texture } = surface(w, h)
  const gradient = ctx.createLinearGradient(0, 110, 0, 540)
  gradient.addColorStop(0, '#2679c7')
  gradient.addColorStop(0.55, '#77c2fa')
  gradient.addColorStop(1, '#fff8df')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  const octaves = [12, 24, 48, 96, 192, 384].map((size) => noise(size, random))
  const pixels = ctx.getImageData(0, 0, w, 512)
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < w; x++) {
      let density = 0
      for (let i = 0; i < octaves.length; i++) density += octaves[i](x / w, y / 1500) * 0.56 ** i
      const alpha = T.MathUtils.clamp((density - 1.14) * 3, 0, 1) * 0.88
      const glow = 115 * Math.exp(-((x - 2510) ** 2 + (y - 294) ** 2) / 48000)
      for (let c = 0; c < 3; c++) {
        const j = (y * w + x) * 4 + c
        pixels.data[j] += alpha * (253 - pixels.data[j]) + glow * (1 - 0.32 * c)
      }
    }
  }
  ctx.putImageData(pixels, 0, 0)
  for (const [layer, color] of ['#a1bbcc', '#799bb0', '#507f88', '#345f62'].entries()) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let i = 0; i <= w; i++) {
      let y = 407 + layer * 30
      octaves.forEach((n, j) => {
        y += (n(i / w, layer * 0.18) - 0.5) * 100 * 0.56 ** j
      })
      ctx.lineTo(i, y - random() * (layer + 1))
    }
    ctx.lineTo(w, h)
    ctx.fill()
  }
  texture.wrapT = T.ClampToEdgeWrapping
  const sky = new T.Mesh(
    new T.CylinderGeometry(400, 400, 628, 128, 1, true),
    new T.MeshBasicMaterial({ map: texture, side: T.BackSide, fog: false, depthWrite: false }),
  )
  sky.renderOrder = -1
  return sky
}
