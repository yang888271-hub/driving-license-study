import { roadReflection, reflectedLayer } from './reflections'
import * as T from 'three'
import { noise, randomSource } from './landscape'
import type { Weather } from '../core/track'

export function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  if (color) map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}
/** 평균이 0.5인 무늬. 색은 물체가 정하고, 무늬는 밝기만 바꾼다. */
function detail(kind: 'asphalt' | 'grass' | 'concrete' | 'paving') {
  const size = 512,
    random = randomSource({ asphalt: 71, grass: 43, concrete: 19, paving: 87 }[kind])
  const broad = noise(5, random),
    mid = noise(22, random),
    fine = noise(120, random)
  return painted(
    size,
    size,
    (ctx) => {
      const image = ctx.createImageData(size, size)
      for (let i = 0; i < size * size; i++) {
        const x = i % size,
          y = Math.floor(i / size),
          u = x / size,
          v = y / size
        const b = broad(u, v) - 0.5,
          m = mid(u, v) - 0.5,
          f = fine(u, v) - 0.5,
          r = random() - 0.5
        let tone = 128
        if (kind === 'asphalt') {
          // 골재 알갱이와 가는 균열
          tone += r * 78 + f * 39 + m * 16 + b * 23
          if (random() > 0.985) tone += 46
          if (Math.abs(mid(u, v) - 0.5) < 0.006 && b > 0.12) tone -= 42
        } else if (kind === 'grass') tone += r * 52 + f * 78 + m * 46 + b * 30
        else if (kind === 'concrete') tone += r * 16 + f * 12 + m * 14 + b * 26
        else {
          // 가로 32, 세로 16칸짜리 보도블록을 엇갈려 놓는다.
          const row = Math.floor(y / 32),
            col = Math.floor((x + (row % 2) * 32) / 64)
          const edge = y % 32 < 2 || (x + (row % 2) * 32) % 64 < 2
          tone += (((row * 31 + (col % 8) * 17) % 7) - 3) * 6 + r * 18 + b * 14 - (edge ? 46 : 0)
        }
        image.data.set([tone, tone, tone, 255], i * 4)
      }
      ctx.putImageData(image, 0, 0)
    },
    false,
  )
}
/** 월드 좌표로 무늬를 입혀서, 길이가 다른 조각을 이어도 무늬가 끊기지 않게 한다. */
function ground<M extends T.MeshStandardMaterial | T.MeshLambertMaterial>(
  material: M,
  map: T.Texture,
  scale: number,
  wear = 0,
  wet = false,
  laneWidth = 0,
  reflection?: ReturnType<typeof roadReflection>,
) {
  const isStd = material instanceof T.MeshStandardMaterial
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap2 = { value: map }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround; varying vec2 vStrip;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 groundPos = vec4(transformed, 1.0);
        vStrip=vec2(0.);
        #ifdef USE_INSTANCING
          vStrip=vec2(position.x,0.5)*length(instanceMatrix[0].xyz);
          groundPos = instanceMatrix * groundPos;
        #endif
        vGround = (modelMatrix * groundPos).xyz;`,
      )
    let frag = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGround; varying vec2 vStrip;\nuniform sampler2D detailMap2;',
      )
      .replace(
        '#include <map_fragment>',
        `vec2 groundUv = vGround.xz + vec2(vGround.y * 0.7);
        float near = texture2D(detailMap2, groundUv * ${scale.toFixed(3)}).r;
        float far = texture2D(detailMap2, groundUv.yx * ${(scale * 0.137).toFixed(4)}).r;
        float polish=0.0;
        ${
          laneWidth
            ? `
        // 차로 중심에서 약 80cm 양쪽은 바퀴가 지나가며 골재가 닳는다.
        float margin = vStrip.y-abs(vStrip.x);
        float lane=abs(mod(vStrip.x,${laneWidth.toFixed(2)})-${(laneWidth * 0.5).toFixed(2)});
        float path=abs(lane-.78+(far-.5)*.29);
        float drift=texture2D(detailMap2,groundUv*.028+vec2(.2,.5)).r;
        polish=(1.0-smoothstep(.04,.46,path))*smoothstep(2.9,3.4,vStrip.y);
        float grit=texture2D(detailMap2,groundUv*.86).r;
        float verge=1.0-smoothstep(.0,.58,margin);
        diffuseColor.rgb*=mix(vec3(.67,.69,.71),vec3(.47,.48,.49),polish)*
          (.92+(grit-.5)*.43+(drift-.5)*1.14);
        // 도로 포장 이음선은 멀리서 깜빡이지 않도록 픽셀 폭에 맞춰 희미해진다.
        float footprint=max(.006,fwidth(vStrip.x));
        float joint=abs(lane-1.63+.17*(far-.5)+.052*(grit-.5));
        float tar=(1.-smoothstep(.008,.021+footprint,joint))*min(1.,.022/footprint);
        float repairMask=texture2D(detailMap2,groundUv*vec2(.042,.016)).r;
        float chips=smoothstep(.56,.62,repairMask+(grit-.5)*.19);
        diffuseColor.rgb*=1.-verge*.36-tar*.44*smoothstep(.42,.54,drift)-chips*.18;
        diffuseColor.rgb*=1.+(grit-.5)*.18;
        diffuseColor.rgb+=vec3(.018,.014,.009)*smoothstep(.32,.82,grit)*verge;
        `
            : ''
        }
        float puddle = ${wet ? 'smoothstep(0.53, 0.66, far * 0.68 + near * 0.34)' : '0.0'};
        diffuseColor.rgb *= near * 2.0 * mix(0.58, 1.42, far) * mix(1.0, 0.74, puddle);
        ${wear ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1), smoothstep(${(1 - wear).toFixed(2)}, 1.0, near * 0.7 + far * 0.62));` : ''}`,
      )
    if (isStd) {
      frag = frag
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = ${
            wet
              ? 'mix(clamp(roughnessFactor * mix(0.8, 1.35, near), 0.16, 0.68), 0.055, puddle)'
              : 'clamp(roughnessFactor * mix(0.82, 1.04, near) - polish*.19, 0.18, 1.0)'
          };`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float micro = (near - 0.5) * (1.0 - puddle * 0.85);
          normal = normalize(normal + vec3(dFdx(micro), dFdy(micro), 0.0) * 1.45);`,
        )
    }
    shader.fragmentShader = frag
    reflection?.attach(shader)
  }
  material.customProgramCacheKey = () => `ground-${laneWidth}-${scale}-${wear}-${wet}-${isStd}`
  return material
}
export type Surface = 'asphalt' | 'grass' | 'concrete' | 'paving' | 'paint' | 'plain'
export function surfaces(weather: Weather, city = false, mobile = false) {
  const reflection = city && weather === 'rain' ? roadReflection(mobile) : undefined
  const wet = weather === 'rain',
    snow = weather === 'snow'
  // 눈이 쌓인 면은 원래 색보다 밝게 한다.
  const white = (r: number, b = r * 1.05) => new T.Color(r, r, b)
  const maps = {
    asphalt: detail('asphalt'),
    grass: detail('grass'),
    concrete: detail('concrete'),
    paving: detail('paving'),
  }
  // 젖은 노면은 어둡고 하늘을 비춘다.
  const materials: Record<Surface, T.Material> = {
    asphalt: ground(
      new T.MeshStandardMaterial({
        roughness: wet ? 0.26 : 0.8,
        metalness: wet ? 0.14 : 0.02,
        color: wet ? 0x979ea8 : 0xffffff,
        envMapIntensity: wet ? 1.75 : 0.52,
      }),
      maps.asphalt,
      0.42,
      0,
      wet,
      city ? 3.5 : 3,
      reflection,
    ),
    grass: ground(new T.MeshLambertMaterial({ color: wet ? 0xaab4a2 : 0xffffff }), maps.grass, 0.31),
    concrete: ground(new T.MeshLambertMaterial(), maps.concrete, 0.36),
    paving: ground(new T.MeshLambertMaterial({ color: wet ? 0x9ea3a8 : 0xffffff }), maps.paving, 0.26),
    paint: ground(
      new T.MeshStandardMaterial({ roughness: wet ? 0.24 : 0.68, envMapIntensity: wet ? 0.95 : 0.48 }),
      maps.asphalt,
      0.42,
      0.16,
      wet,
    ),
    plain: new T.MeshLambertMaterial(),
  }
  if (snow) {
    for (const [name, r] of [
      ['asphalt', 3.1],
      ['concrete', 1.6],
      ['paving', 2.1],
      ['paint', 0.95],
    ] as const)
      (materials[name] as T.MeshStandardMaterial).color.copy(white(r))
  }
  return {
    materials,
    reflection,
    dispose() {
      reflection?.dispose()
      for (const m of Object.values(maps)) m.dispose()
      for (const m of Object.values(materials)) m.dispose()
    },
  }
}
/** 같은 모양을 한 번에 그리는 묶음 */
export function batcher(world: T.Scene) {
  const groups = new Map<
    string,
    { geo: T.BufferGeometry; mat: T.Material; items: [T.Matrix4, T.Color][]; cast: boolean }
  >()
  const meshes: T.InstancedMesh[] = []
  return {
    add(geo: T.BufferGeometry, mat: T.Material, matrix: T.Matrix4, color: T.ColorRepresentation, cast = false) {
      const key = geo.uuid + mat.uuid + cast
      if (!groups.has(key)) groups.set(key, { geo, mat, items: [], cast })
      groups.get(key)!.items.push([matrix, new T.Color(color)])
    },
    build() {
      for (const { geo, mat, items, cast } of groups.values()) {
        const mesh = new T.InstancedMesh(geo, mat, items.length)
        items.forEach(([m, c], i) => {
          mesh.setMatrixAt(i, m)
          mesh.setColorAt(i, c)
        })
        if (mat instanceof T.MeshLambertMaterial && mat.map && cast) mesh.layers.enable(reflectedLayer)
        mesh.castShadow = cast
        mesh.receiveShadow = true
        world.add(mesh)
        meshes.push(mesh)
      }
      groups.clear()
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
    },
  }
}
