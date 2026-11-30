import * as THREE from 'three'

export type StudioPreset = 'obsidian' | 'titanium' | 'xray' | 'blueprint'
export type SceneMode = 'hero' | 'explode' | 'thermal' | 'studio'

export function createThermalUniforms() {
  return {
    uScan: { value: -4.5 },
    uLoad: { value: 0.55 },
    uXRay: { value: 0 },
    uLocalFromWorld: { value: new THREE.Matrix4() },
  }
}

export function finishSurface(
  material: THREE.MeshStandardMaterial,
  uniforms: ReturnType<typeof createThermalUniforms>,
  shell: boolean,
  cavity?: 'fin' | 'impeller',
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.uniforms.uXRayDensity = { value: material.userData.xrayDensity ?? 1 }
    shader.vertexShader =
      'varying vec3 vBoardPosition;\nuniform mat4 uLocalFromWorld;\n' + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      'vBoardPosition = (uLocalFromWorld * modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>',
    )
    shader.fragmentShader =
      `
      varying vec3 vBoardPosition;
      uniform float uScan, uLoad, uXRay, uXRayDensity;
      vec3 infrared(float t) {
        vec3 c=mix(vec3(.025,.008,.19),vec3(.02,.34,.9),smoothstep(.0,.3,t));
        c=mix(c,vec3(.70,.04,.37),smoothstep(.25,.49,t));
        c=mix(c,vec3(1.,.15,.015),smoothstep(.46,.67,t));
        return mix(c,vec3(1.,.95,.32),smoothstep(.65,.94,t));
      }
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      ${cavity === 'fin' ? 'outgoingLight *= mix(.065, 1., smoothstep(.045, .50, vColor.r));' : ''}
      ${cavity === 'impeller' ? 'outgoingLight *= vColor.r;' : ''}
      #include <opaque_fragment>
      float hot=exp(-length(vBoardPosition.xy*vec2(.69,1.8))*(2.6-1.65*uLoad));
      float rib=.034*sin(vBoardPosition.x*58.+vBoardPosition.y*12.);
      float temperature=.13+hot*(.42+.5*uLoad)+rib+.05*dot(normal,vec3(.42,.85,.3));
      float scan=1.-smoothstep(uScan-.025,uScan+.025,vBoardPosition.x);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,infrared(temperature),scan);
      gl_FragColor.rgb+=vec3(.35,1.2,.05)*(1.-smoothstep(.0,.010,abs(vBoardPosition.x-uScan)));
      ${
        shell
          ? `float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.18,.49,.25)*(.12+1.45*rim),uXRay);
      gl_FragColor.a*=mix(1.,.065+.58*rim,uXRay)*mix(1.,uXRayDensity,smoothstep(.25,.90,uXRay));`
          : ''
      }
    `,
    )
  }
  material.customProgramCacheKey = () => (shell ? 'fe-shell' : 'fe-solid') + (cavity ?? '')
  return material
}

// Each texel carries a streamline's radius, angle, fan index and travel phase.
// Integration stays on the GPU. The CPU only supplies elapsed time and load.
export const flowStep = `
uniform float uStep;
uniform float uLoad;
void main(){
  vec4 p=texture2D(textureFlow,gl_FragCoord.xy/resolution.xy);
  // Analytic two-octave curl of a stream function in radius/azimuth space.
  vec2 q=p.xy*6.2831853;
  float t=p.w*6.2831853;
  vec2 curl=vec2(cos(q.y+t)*sin(q.x-t),-cos(q.x-t)*sin(q.y+t));
  curl+=.36*vec2(cos(2.*q.y-t)*sin(2.*q.x+t),-cos(2.*q.x+t)*sin(2.*q.y-t));
  p.xy+=uStep*(.013+.027*uLoad)*curl;
  p.x=clamp(p.x,.002,.998);
  p.y=fract(p.y+uStep*.040*uLoad);
  p.w=fract(p.w+uStep*(.095+.38*uLoad)*(.86+.24*p.x));
  gl_FragColor=p;
}`

export const flowVertex = `
attribute vec2 lookup;
attribute vec4 initial;
uniform sampler2D uFlow;
uniform float uHasTexture, uTime, uLoad, uPixelRatio;
varying vec3 vColor;
varying float vOpacity;
void main(){
  vec4 s=initial;
  if(uHasTexture>.5) s=texture2D(uFlow,lookup);
  else s.w=fract(s.w+uTime*(.095+.38*uLoad)*(.86+.24*s.x));
  float p=s.w;
  float angle=s.y*6.283185+sin(p*6.283+s.y*10.)*.18+p*(1.1+uLoad);
  float radius=(.13+.78*sqrt(s.x))*(1.+pow(abs(2.*p-1.),2.)*.44);
  bool tail=s.z>.5;
  vec3 pos=vec3((tail?1.505:-1.505)+radius*cos(angle),radius*sin(angle),(p-.52)*3.5);
  if(tail){
    pos.y+=smoothstep(.57,1.,p)*(.55+.25*s.x);
  } else {
    // The PCB closes this passage. Turn into the horizontal fins and
    // flatten the stream to the height of the I/O-bracket exhaust windows.
    float bend=smoothstep(.38,.68,p);
    pos.x=mix(pos.x,-1.505-2.65*smoothstep(.40,1.,p),bend);
    pos.z=mix(pos.z,-.13+.12*s.x,bend);
  }
  vec4 mv=modelViewMatrix*vec4(pos,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp((1.2+1.25*s.x)*uPixelRatio*(8./max(1.,-mv.z)),1.,5.5);
  vColor=mix(vec3(.0,.81,1.),vec3(1.,.10,.035),smoothstep(.43,.62,p));
  vOpacity=(.17+.45*s.x)*smoothstep(0.,.15,p)*(1.-smoothstep(.82,1.,p));
}`

export const flowFragment = `
varying vec3 vColor;
varying float vOpacity;
void main(){
  float a=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));
  if(a<.01) discard;
  gl_FragColor=vec4(vColor*1.45,vOpacity*a);
}`
