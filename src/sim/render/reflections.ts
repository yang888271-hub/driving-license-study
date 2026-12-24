import * as T from 'three'

// 도로 자체가 반사 패스를 다시 읽지 않도록 외부 물체만 별도 레이어로 묶는다.
export const reflectedLayer = 2

export function roadReflection(mobile: boolean) {
  const target = new T.WebGLRenderTarget(mobile ? 320 : 576, mobile ? 160 : 288)
  const mirror = new T.PerspectiveCamera()
  const projection = new T.Matrix4()
  const strength = { value: 0 }
  return {
    attach(shader: T.WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms, {
        reflectedScene: { value: target.texture },
        roadProjection: { value: projection },
        rainStrength: strength,
      })
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D reflectedScene;
          uniform mat4 roadProjection;
          uniform float rainStrength;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          if(rainStrength>0. && abs(vGround.y)<.04){
            vec4 pos=roadProjection*vec4(vGround,1.);
            vec2 uv=pos.xy/max(.001,pos.w)*.5+.5;
            vec2 edge=min(uv,1.-uv);
            float mask=smoothstep(.0,.04,min(edge.x,edge.y));
            uv+=vec2(grit-.5,near-.5)*vec2(.035,.105);
            vec3 image=texture2D(reflectedScene,uv).rgb;
            float amount=rainStrength*mask*(.22+.46*puddle+.11*polish);
            outgoingLight=mix(outgoingLight,image*.68,amount);
          }
          #include <opaque_fragment>`,
        )
    },
    draw(renderer: T.WebGLRenderer, world: T.Scene, camera: T.PerspectiveCamera, active: boolean) {
      strength.value = 0
      if (!active) return
      mirror.copy(camera, false)
      mirror.layers.set(reflectedLayer)
      mirror.position.y *= -1
      mirror.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z, 'YXZ')
      mirror.updateMatrixWorld()
      projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      renderer.render(world, mirror)
      renderer.setRenderTarget(previous)
      strength.value = 1
    },
    reset() {
      strength.value = 0
    },
    dispose() {
      target.dispose()
    },
  }
}
