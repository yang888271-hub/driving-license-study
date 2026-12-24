import { reflectedLayer } from './reflections'
import * as T from 'three'
import { offset, type Point, type Weather } from '../core/track'
import { randomSource } from './landscape'
import { painted } from './materials'

type Style = 'glass' | 'brick' | 'tile' | 'apartment'
const STYLES: Style[] = ['glass', 'brick', 'tile', 'apartment']
const TILE = 12.8 // 무늬 한 장이 덮는 크기(m). 4층 × 4칸
const wall = { glass: '#677a88', brick: '#805f51', tile: '#b2b2ab', apartment: '#d1cfc4' }

function facade(style: Style, lit: boolean) {
  const random = randomSource(STYLES.indexOf(style) * 37 + 5)
  return painted(512, 512, (ctx) => {
    ctx.fillStyle = lit ? '#000' : wall[style]
    ctx.fillRect(0, 0, 512, 512)
    if (!lit) {
      if (style === 'brick')
        for (let y = 0; y < 512; y += 5)
          for (let x = (y % 10) * 1.3 - 13; x < 512; x += 13) {
            ctx.fillStyle = `rgb(${110 + random() * 24} ${77 + random() * 20} ${62 + random() * 16})`
            ctx.fillRect(x, y, 12, 4)
          }
      else
        for (let i = 0; i < 2600; i++) {
          ctx.fillStyle = `rgba(${random() > 0.5 ? '255,255,255' : '60,60,55'},.05)`
          ctx.fillRect(random() * 512, random() * 512, 3 + random() * 16, 1 + random() * 5)
        }
      // 빗물 자국
      for (let i = 0; i < 26; i++) {
        const x = random() * 512,
          g = ctx.createLinearGradient(0, 0, 0, 512)
        g.addColorStop(random() * 0.6, 'rgba(40,38,34,.09)')
        g.addColorStop(1, 'rgba(40,38,34,0)')
        ctx.fillStyle = g
        ctx.fillRect(x, 0, 2 + random() * 7, 512)
      }
    }
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        const x = col * 128,
          y = row * 128
        const [wx, wy, ww, wh] =
          style === 'glass' ? [4, 6, 120, 92] : style === 'apartment' ? [12, 22, 104, 76] : [22, 26, 84, 68]
        const on = random() < 0.42
        if (lit) {
          if (!on) continue
          ctx.fillStyle = ['#ffd58c', '#ffe9c0', '#dfeaff'][Math.floor(random() * 3)]
          ctx.globalAlpha = 0.55 + random() * 0.45
          ctx.shadowColor = ctx.fillStyle
          ctx.shadowBlur = 18
          ctx.fillRect(x + wx, y + wy, ww, wh)
          ctx.shadowBlur = 0
          ctx.fillStyle = '#0f1724b8'
          ctx.fillRect(x + wx + ww / 2 - 2, y + wy, 4, wh)
          ctx.fillRect(x + wx, y + wy + wh * 0.25, ww, 2)
          ctx.fillStyle = '#37281966'
          ctx.fillRect(x + wx, y + wy, ww * random() * 0.48, wh)
          ctx.fillRect(x + wx, y + wy + wh * 0.78, ww, wh * 0.22)
          ctx.globalAlpha = 1
          continue
        }
        if (style !== 'glass') {
          ctx.fillStyle = '#131e2980'
          ctx.fillRect(x + wx - 3, y + wy - 4, ww + 7, wh + 12)
          ctx.fillStyle = '#0000002e'
          ctx.fillRect(x + wx - 3, y + wy - 3, ww + 6, wh + 9)
          ctx.fillStyle = '#919899'
          ctx.fillRect(x + wx - 2, y + wy - 2, ww + 4, wh + 4)
        }
        const glass = ctx.createLinearGradient(x, y + wy, x + ww * 0.6, y + wy + wh)
        const sky = 92 + random() * 36
        glass.addColorStop(0, `rgb(${sky} ${sky + 24} ${sky + 44})`)
        glass.addColorStop(0.5, '#46586a')
        glass.addColorStop(1, '#27333f')
        ctx.fillStyle = glass
        ctx.fillRect(x + wx, y + wy, ww, wh)
        if (random() < 0.45) {
          ctx.fillStyle = `rgba(${212 + random() * 30},${206 + random() * 26},192,.62)`
          ctx.fillRect(x + wx, y + wy, ww, wh * (0.2 + random() * 0.5))
        }
        // 창 안쪽의 깊이와 창틀이 만드는 그림자
        const recess = ctx.createLinearGradient(0, y + wy, 0, y + wy + wh)
        recess.addColorStop(0, '#07121bca')
        recess.addColorStop(0.14, '#14283822')
        recess.addColorStop(0.95, '#10182100')
        recess.addColorStop(1, '#0b17245c')
        ctx.fillStyle = recess
        ctx.fillRect(x + wx, y + wy, ww, wh)
        ctx.fillStyle = '#040d1988'
        ctx.fillRect(x + wx, y + wy, 4, wh)
        ctx.fillStyle = '#ffffef4f'
        ctx.fillRect(x + wx, y + wy + wh, ww, 2)
        ctx.fillStyle = '#0c14185e'
        ctx.fillRect(x + wx, y + wy + wh + 3, ww + 2, 4)
        ctx.fillStyle = style === 'glass' ? '#4b5963' : '#919999'
        ctx.fillRect(x + wx + ww / 2 - 2, y + wy, 3, wh)
        if (style === 'apartment') {
          ctx.fillStyle = '#b9bcbb'
          ctx.fillRect(x + 6, y + 82, 116, 24)
          ctx.fillStyle = '#8d9291'
          for (let i = 0; i < 15; i++) ctx.fillRect(x + 9 + i * 7.7, y + 84, 2, 20)
        } else if (random() < 0.3 && style !== 'glass') {
          // 실외기
          ctx.fillStyle = '#0003'
          ctx.fillRect(x + wx + 47, y + wy + wh + 3, 32, 22)
          ctx.fillStyle = '#dcdedd'
          ctx.fillRect(x + wx + 45, y + wy + wh, 30, 21)
          ctx.fillStyle = '#4f5961'
          for (let n = 0; n < 6; n++) ctx.fillRect(x + wx + 65, y + wy + wh + 4 + n * 2, 7, 0.9)
          ctx.fillStyle = '#7d8486'
          ctx.beginPath()
          ctx.arc(x + wx + 57, y + wy + wh + 10, 8, 0, 7)
          ctx.fill()
        }
        ctx.fillStyle = '#00000020'
        ctx.fillRect(x, y + 124, 128, 3)
      }
  })
}
// 실제 상호가 아니라 지어낸 이름이다.
const SHOPS = [
  ['한빛약국', '#17864e'],
  ['골목분식', '#d2402f'],
  ['온누리의원', '#2166b1'],
  ['새봄마트', '#e08a16'],
  ['바른안경', '#363c46'],
  ['달콤제과', '#a45e2c'],
  ['으뜸부동산', '#254a86'],
  ['맑은세탁', '#2596a8'],
]
function shopFront(lit: boolean) {
  const random = randomSource(77)
  return painted(2048, 256, (ctx) => {
    SHOPS.forEach(([name, color], i) => {
      const x = i * 256
      ctx.fillStyle = lit ? '#000' : '#5a5f63'
      ctx.fillRect(x, 0, 256, 256)
      ctx.fillStyle = color
      ctx.fillRect(x + 4, 6, 248, 72)
      ctx.fillStyle = '#16253750'
      ctx.fillRect(x + 4, 6, 248, 72)
      ctx.fillStyle = '#fff6da88'
      ctx.fillRect(x + 9, 72, 238, 2)
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 37px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(name, x + 128, 53, 218)
      const g = ctx.createLinearGradient(0, 84, 0, 250)
      g.addColorStop(0, lit ? '#ffe2a8' : '#8ea3b1')
      g.addColorStop(1, lit ? '#6b5636' : '#2b3740')
      ctx.fillStyle = g
      ctx.fillRect(x + 8, 86, 240, 164)
      // 진열대, 펜던트 조명, 유리문
      for (let j = 0; j < 3; j++) {
        const y = 164 + j * 29
        for (let n = 0; n < 13; n++) {
          const h = 7 + random() * 14
          ctx.fillStyle = `hsla(${random() * 85} 41% ${33 + random() * 43}% / .76)`
          ctx.fillRect(x + 12 + n * 11, y - h, 9, h)
        }
        ctx.fillStyle = lit ? '#472f24' : '#2c2c30'
        ctx.fillRect(x + 9, y, 149, 5)
      }
      for (let n = 0; n < 4; n++) {
        const cx = x + 32 + n * 61
        ctx.fillStyle = '#201d1b'
        ctx.fillRect(cx, 85, 2, 24)
        ctx.fillStyle = lit ? '#fff4ce' : '#e6d9ba'
        ctx.fillRect(cx - 10, 108, 21, 5)
      }
      ctx.fillStyle = lit ? '#ffeacc30' : '#95bada50'
      ctx.fillRect(x + 8, 90, 240, 92)
      ctx.fillStyle = '#181f28'
      for (const px of [6, 83, 159, 246]) ctx.fillRect(x + px, 84, 5, 168)
      for (const py of [84, 124, 241]) ctx.fillRect(x + 6, py, 244, 6)
      ctx.fillStyle = '#e0dacf'
      ctx.fillRect(x + 175, 167, 3, 45)
      ctx.fillStyle = 'rgba(0,0,0,.32)'
      ctx.fillRect(x, 79, 256, 15)
    })
  })
}
export function buildings(world: T.Scene, weather: Weather, mobile: boolean, chunk: (p: Point) => string) {
  type Bin = { p: number[]; n: number[]; uv: number[] }
  const bins = new Map<string, Bin>()
  const night = weather === 'night',
    dusk = weather === 'sunset',
    lit = night || dusk
  const made: { dispose(): void }[] = []
  function bin(key: string) {
    if (!bins.has(key)) bins.set(key, { p: [], n: [], uv: [] })
    return bins.get(key)!
  }
  /** p는 바닥 중심, w는 길과 직각 방향, l은 길 방향 크기 */
  function face(b: Bin, corners: number[][], normal: number[], uv: number[][]) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      b.p.push(...corners[i])
      b.n.push(...normal)
      b.uv.push(...uv[i])
    }
  }
  const at = (p: Point, f: number, r: number, h: number) => {
    const q = offset(p, f, r)
    return [q.y, h, -q.x]
  }
  function block(p: Point, w: number, l: number, h: number, style: Style, base = 0) {
    // 휴대폰에서는 외벽 종류를 줄여 그리는 횟수를 아낀다.
    if (mobile && style === 'glass') style = 'tile'
    const b = bin(style + '|' + chunk(p)),
      roof = bin('roof|' + chunk(p))
    const shift = Math.abs(Math.round(p.x + p.y)) % 4
    const sides: [number[], number[], number, number][] = [
      [[-l / 2, w / 2], [l / 2, w / 2], l, 1],
      [[l / 2, -w / 2], [-l / 2, -w / 2], l, 1],
      [[l / 2, w / 2], [l / 2, -w / 2], w, 1],
      [[-l / 2, -w / 2], [-l / 2, w / 2], w, 1],
    ]
    for (const [a, c, size] of sides) {
      const u0 = shift / 4,
        u1 = u0 + Math.max(1, Math.round((size / TILE) * 4)) / 4,
        v1 = Math.max(1, Math.round(((h - base) / TILE) * 4)) / 4
      const A = at(p, a[0], a[1], base),
        B = at(p, c[0], c[1], base)
      const n = new T.Vector3(B[0] - A[0], 0, B[2] - A[2]).normalize().cross(new T.Vector3(0, 1, 0))
      face(b, [A, B, [B[0], h, B[2]], [A[0], h, A[2]]], n.toArray(), [
        [u0, 0],
        [u1, 0],
        [u1, v1],
        [u0, v1],
      ])
    }
    const lid = (f: number, r: number, ww: number, ll: number, y: number, y0: number) => {
      const q = offset(p, f, r)
      const c = [
        [-ll / 2, -ww / 2],
        [ll / 2, -ww / 2],
        [ll / 2, ww / 2],
        [-ll / 2, ww / 2],
      ].map(([a, d]) => at(q, a, d, y))
      face(
        roof,
        [c[3], c[2], c[1], c[0]],
        [0, 1, 0],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      )
      for (let i = 0; i < 4; i++) {
        const A = c[(i + 1) % 4],
          B = c[i]
        const n = new T.Vector3(B[0] - A[0], 0, B[2] - A[2]).normalize().cross(new T.Vector3(0, 1, 0))
        face(roof, [[A[0], y0, A[2]], [B[0], y0, B[2]], B, A], n.toArray(), [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ])
      }
    }
    lid(0, 0, w + 0.3, l + 0.3, h + 0.5, h)
    if (w > 8) lid(l * 0.22, -w * 0.1, w * 0.36, l * 0.24, h + 3, h)
  }
  function shops(p: Point, d: number, l: number, seed: number) {
    // d는 건물 중심에서 길 쪽 벽까지. 부호가 길의 방향이다.
    const b = bin('shop|' + chunk(p)),
      n = Math.max(1, Math.round(l / 5.6)),
      size = l / n,
      side = Math.sign(d)
    for (let i = 0; i < n; i++) {
      const cell = (seed + i * 3) % 8,
        f0 = side * (-l / 2 + i * size),
        f1 = side * (-l / 2 + (i + 1) * size),
        r = d + side * 0.08
      const A = at(p, f0, r, 0),
        B = at(p, f1, r, 0)
      const normal = new T.Vector3(B[0] - A[0], 0, B[2] - A[2]).normalize().cross(new T.Vector3(0, 1, 0))
      face(b, [A, B, [B[0], 4.1, B[2]], [A[0], 4.1, A[2]]], normal.toArray(), [
        [cell / 8 + 0.002, 0.01],
        [(cell + 1) / 8 - 0.002, 0.01],
        [(cell + 1) / 8 - 0.002, 0.99],
        [cell / 8 + 0.002, 0.99],
      ])
    }
  }
  function build() {
    const mats = new Map<string, T.Material>()
    for (const [key, b] of bins) {
      const name = key.split('|')[0]
      if (!mats.has(name)) {
        if (name === 'roof')
          mats.set(name, new T.MeshLambertMaterial({ color: weather === 'snow' ? 0xf4f7fa : 0x9a9c9b }))
        else {
          const map = name === 'shop' ? shopFront(false) : facade(name as Style, false)
          const glow = lit ? (name === 'shop' ? shopFront(true) : facade(name as Style, true)) : null
          mats.set(
            name,
            new T.MeshLambertMaterial({
              map,
              emissive: lit ? 0xffffff : 0,
              emissiveMap: glow,
              emissiveIntensity: night ? (name === 'shop' ? 0.9 : 0.6) : name === 'shop' ? 0.42 : 0.24,
            }),
          )
          made.push(map)
          if (glow) made.push(glow)
        }
        const mat = mats.get(name)!
        if (name !== 'roof') {
          // 시점에 따라 달라지는 하늘과 맞은편 건물의 반사를 창 영역에만 더한다.
          mat.onBeforeCompile = (shader) => {
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nvarying vec3 facadePos;')
              .replace(
                '#include <project_vertex>',
                '#include <project_vertex>\nfacadePos=(modelMatrix*vec4(transformed,1.)).xyz;',
              )
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', '#include <common>\nvarying vec3 facadePos;')
              .replace(
                '#include <opaque_fragment>',
                `
                vec3 ray=normalize(facadePos-cameraPosition);
                float edge=1.-abs(dot(normal,normalize(vViewPosition)));
                float pane=smoothstep(.004,.031,diffuseColor.b-diffuseColor.r);
                vec3 ref=reflect(ray,inverseTransformDirection(normal,viewMatrix));
                float skyline=floor(atan(ref.x,ref.z)*12.);
                float roof=.19+.27*fract(sin(skyline*42.7)*293.7);
                float visibleSky=smoothstep(roof-.016,roof+.02,ref.y+facadePos.y*.013);
                vec3 skyTone= ${night ? 'vec3(.013,.023,.04)' : dusk ? 'vec3(1.0,.51,.24)' : 'vec3(.44,.67,.91)'};
                float glassLight=(.048+.42*pow(edge,3.))*(.32+.68*visibleSky);
                outgoingLight+=pane*skyTone*glassLight;
                outgoingLight*=mix(.54,1.,smoothstep(.0,6.5,facadePos.y));
                #include <opaque_fragment>`,
              )
          }
          mat.customProgramCacheKey = () => 'facade-' + weather
        }
        made.push(mat)
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(b.p, 3))
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2))
      const mesh = new T.Mesh(geo, mats.get(name)!)
      mesh.castShadow = name !== 'shop' && !mobile
      mesh.receiveShadow = true
      mesh.layers.enable(reflectedLayer)
      world.add(mesh)
      made.push(geo)
    }
    bins.clear()
  }
  return { block, shops, build, dispose: () => made.forEach((m) => m.dispose()) }
}
