import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from './materials'
import { randomSource } from './landscape'

function tint(geo: T.BufferGeometry, color: (x: number, y: number, z: number) => T.Color) {
  const p = geo.attributes.position,
    out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) color(p.getX(i), p.getY(i), p.getZ(i)).toArray(out, i * 3)
  geo.setAttribute('color', new T.BufferAttribute(out, 3))
  return geo
}
/** 잎 뭉치 카드를 둥글게 모은 나무. 높이 1을 기준으로 만들고 크기는 놓을 때 정한다. */
function crown(seed: number, cards: number, tall: boolean) {
  const random = randomSource(seed),
    parts: T.BufferGeometry[] = [],
    center = new T.Vector3(0, tall ? 0.6 : 0.66, 0),
    normal = new T.Vector3()
  // 큰 가지 덩어리를 먼저 잡고 그 둘레에 잎을 붙인다.
  const lobes = Array.from({ length: tall ? 5 : 7 }, (_, i) => {
    const angle = i * 2.4 + random(),
      r = (tall ? 0.09 : 0.19) * Math.sqrt(i / 6 + 0.1)
    return new T.Vector3(
      Math.cos(angle) * r,
      (tall ? 0.36 + i * 0.12 : 0.52 + 0.26 * random()) + 0.02,
      Math.sin(angle) * r,
    )
  })
  for (let i = 0; i < cards; i++) {
    const lobe = lobes[i % lobes.length],
      theta = random() * Math.PI * 2,
      up = random() * 2 - 1,
      flat = Math.sqrt(1 - up * up)
    const radius = (tall ? 0.115 : 0.17) * (0.62 + 0.42 * random())
    normal.set(Math.cos(theta) * flat, up, Math.sin(theta) * flat)
    const at = lobe.clone().addScaledVector(normal, radius)
    const size = (tall ? 0.17 : 0.23) * (0.75 + random() * 0.5)
    const card = new T.PlaneGeometry(size, size)
    card.rotateZ(random() * 6.3)
    card.lookAt(normal.clone().add(new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)))
    card.translate(at.x, at.y, at.z)
    // 카드마다 다른 법선을 쓰면 조각나 보이므로 나무 중심에서 바깥쪽으로 맞춘다.
    const p = card.attributes.position,
      n = card.attributes.normal
    for (let j = 0; j < p.count; j++) {
      normal.set(p.getX(j), p.getY(j), p.getZ(j)).sub(center).normalize()
      normal.y += 0.35
      normal.normalize()
      n.setXYZ(j, normal.x, normal.y, normal.z)
    }
    const depth = Math.min(1, at.distanceTo(center) / 0.32),
      shade = (0.46 + 0.4 * depth + 0.3 * (at.y - 0.45)) * (0.86 + random() * 0.28)
    parts.push(tint(card, () => new T.Color(shade, shade, shade * 0.94)))
  }
  return mergeGeometries(parts)
}
function trunk() {
  const parts: T.BufferGeometry[] = []
  const stem = new T.CylinderGeometry(0.014, 0.026, 0.62, 7)
  stem.translate(0, 0.31, 0)
  parts.push(stem)
  for (let i = 0; i < 4; i++) {
    const limb = new T.CylinderGeometry(0.004, 0.011, 0.3, 5)
    limb.translate(0, 0.15, 0)
    limb.rotateZ(0.62)
    limb.rotateY(i * 1.7)
    limb.translate(0, 0.42 + i * 0.03, 0)
    parts.push(limb)
  }
  return mergeGeometries(parts)
}
export function plants(mobile: boolean, snow = false) {
  const random = randomSource(31)
  const leaf = painted(256, 256, (ctx) => {
    for (let i = 0; i < 230; i++) {
      const angle = random() * 6.3,
        r = Math.sqrt(random()) * 104,
        light = 26 + random() * 24
      ctx.save()
      ctx.translate(128 + r * Math.cos(angle), 128 + r * Math.sin(angle))
      ctx.rotate(random() * 6.3)
      ctx.fillStyle = `hsl(${78 + random() * 24} ${24 + random() * 15}% ${light}%)`
      ctx.beginPath()
      ctx.ellipse(0, 0, 12 + random() * 7, 5 + random() * 4, 0, 0, 7)
      ctx.fill()
      ctx.restore()
    }
  })
  leaf.wrapS = leaf.wrapT = T.ClampToEdgeWrapping
  const leaves = new T.MeshLambertMaterial({
    map: leaf,
    alphaTest: 0.42,
    alphaToCoverage: true,
    side: T.DoubleSide,
    vertexColors: true,
  })
  // 눈이 얹힌 나무는 희끗하고 푸른빛이 준다.
  if (snow) {
    leaves.color.setRGB(1.5, 1.25, 2)
    leaves.emissive.setRGB(0.3, 0.33, 0.37)
  }
  const grain = painted(128, 256, (ctx) => {
    const rng = randomSource(17)
    ctx.fillStyle = '#dcd6ce'
    ctx.fillRect(0, 0, 128, 256)
    for (let i = 0; i < 820; i++) {
      ctx.fillStyle = i % 3 ? '#352c2044' : '#ffffff55'
      const x = rng() * 128,
        y = rng() * 256
      ctx.fillRect(x, y, 1 + rng() * 4, 4 + rng() * 45)
    }
  })
  const bark = new T.MeshLambertMaterial({ map: grain })
  const dense = mobile ? 0.62 : 1
  return {
    leaves,
    bark,
    round: [crown(5, Math.round(150 * dense), false), crown(11, Math.round(150 * dense), false)],
    tall: crown(23, Math.round(130 * dense), true),
    far: crown(41, 44, false),
    trunk: trunk(),
    dispose() {
      leaf.dispose()
      leaves.dispose()
      grain.dispose()
      bark.dispose()
    },
  }
}
