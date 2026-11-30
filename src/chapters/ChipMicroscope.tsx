import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'

export const chipRegions = [
  { name: 'New SM', point: [0.28, 0.32], short: 'SM' },
  { name: 'Tensor Cores', point: [0.7, 0.32], short: 'TENSOR' },
  { name: 'RT Cores', point: [0.3, 0.68], short: 'RT' },
  { name: 'NVENC', point: [0.7, 0.68], short: 'NVENC' },
]

const VERT = `attribute vec2 aPos; varying vec2 uv;
void main(){ uv=vec2(aPos.x*.5+.5,.5-aPos.y*.5);gl_Position=vec4(aPos, 0., 1.); }`
const FRAG = `precision mediump float;
varying vec2 uv; uniform float uAge; uniform vec2 uOrigin;
float lines(vec2 xy,vec2 density) {
  vec2 p=abs(fract(xy*density)-.5);
  return 1.-smoothstep(.022,.084,min(p.x,p.y));
}
void main(){
  vec2 d=uv-uOrigin;
  float dist=length(d)+.045*sin(d.x*14.)*cos(d.y*12.);
  float wave=exp(-abs(dist-uAge*.91)*46.)*(1.-smoothstep(.73,1.1,uAge));
  float traces=max(lines(uv,vec2(122.,79.)),lines(vec2(uv.x+uv.y,uv.y),vec2(62.,16.))*.52);
  float aura=exp(-dot(d,d)*45.)*.095;
  float alpha=clamp(wave*(.24+.76*traces)+aura,0.,1.);
  gl_FragColor=vec4(.60,.99,.09,alpha);
}`

function paintDie(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.width = canvas.height = 800
  let seed = 205
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const base = ctx.createLinearGradient(0, 0, 800, 780)
  base.addColorStop(0, '#809480')
  base.addColorStop(0.22, '#354748')
  base.addColorStop(0.57, '#6c715c')
  base.addColorStop(1, '#273b37')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 800, 800)
  // Individual SRAM, logic, routing and bus blocks share a mirrored floorplan.
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = 12 + col * 97.4,
        y = 12 + row * 97.4,
        flip = col >= 4
      ctx.save()
      ctx.translate(flip ? x + 92 : x, y)
      if (flip) ctx.scale(-1, 1)
      const tone = 26 + Math.floor(random() * 28)
      ctx.fillStyle = `rgb(${tone},${tone + 13},${tone + 9})`
      ctx.fillRect(0, 0, 92, 92)
      for (let lane = 0; lane < 4; lane++) {
        const top = lane * 23 + 2
        const bank = row < 4 ? (flip ? '#8b8c70' : '#698785') : flip ? '#77857b' : '#8c796b'
        ctx.fillStyle = lane % 2 ? bank : '#636e68'
        ctx.fillRect(2, top, 63, 19)
        for (let line = 0; line < 10; line++) {
          ctx.fillStyle = line % 3 === 1 ? '#394c48' : '#a2a08a'
          ctx.fillRect(3, top + line * 1.8, 58 - random() * 9, 0.75)
        }
        if (row >= 4 || flip) {
          const pitch = flip ? 5.6 : 9.1
          for (let bus = 0; bus < 62; bus += pitch) {
            ctx.fillStyle = bus % 3 < 1.5 ? '#30423cd9' : '#d8c391ad'
            ctx.fillRect(3 + bus, top, 1, 18)
          }
        }
        for (let register = 0; register < 8; register++) {
          ctx.fillStyle = random() > 0.6 ? '#8d9b81' : '#3c5048'
          ctx.fillRect(66 + (register % 3) * 7, top + Math.floor(register / 3) * 6.1, 5.9, 4.8)
        }
      }
      ctx.restore()
    }
  }
  for (let line = 0; line < 70; line++) {
    const h = random() > 0.5,
      n = Math.floor(random() * 8) * 97.4 + 7 + random() * 4
    ctx.fillStyle = random() > 0.4 ? 'rgba(211,207,154,.55)' : 'rgba(33,47,40,.8)'
    ctx.fillRect(h ? 0 : n, h ? n : 0, h ? 800 : 0.8, h ? 0.8 : 800)
  }
  const center = ctx.createLinearGradient(272, 360, 528, 434)
  center.addColorStop(0, '#6b766a')
  center.addColorStop(0.47, '#c4c9b7')
  center.addColorStop(1, '#747d72')
  ctx.fillStyle = '#192721'
  ctx.fillRect(263, 352, 274, 96)
  ctx.fillStyle = center
  ctx.fillRect(267, 356, 266, 88)
  ctx.fillStyle = '#28332d'
  ctx.textAlign = 'center'
  ctx.font = 'bold 33px Arial,sans-serif'
  ctx.fillText('GB205', 400, 404)
  ctx.font = '12px monospace'
  ctx.fillText('NVIDIA  /  BLACKWELL', 400, 426)
}

type Props = {
  selected: number
  pulse: number
  point: number[]
  reduced: boolean
  select: (index: number, point?: number[]) => void
}

export default function ChipMicroscope({ selected, pulse, point, reduced, select }: Props) {
  const die = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const animate = useRef<((point: number[], reduced: boolean) => void) | null>(null)
  const [gpuPulse, setGpuPulse] = useState(false)
  useEffect(() => {
    if (die.current) paintDie(die.current)
    const canvas = overlay.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false })
    if (!gl) return
    const make = (kind: number, src: string) => {
      const s = gl.createShader(kind)
      if (!s) return null
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s)
        return null
      }
      return s
    }
    const vs = make(gl.VERTEX_SHADER, VERT),
      fs = make(gl.FRAGMENT_SHADER, FRAG),
      program = gl.createProgram()
    if (!program || !vs || !fs) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return
    }
    gl.useProgram(program)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )
    const attr = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(attr)
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0)
    const age = gl.getUniformLocation(program, 'uAge'),
      origin = gl.getUniformLocation(program, 'uOrigin')
    let raf = 0
    setGpuPulse(true)
    animate.current = (position, staticOnly) => {
      const start = performance.now()
      cancelAnimationFrame(raf)
      const render = (now: number) => {
        const elapsed = staticOnly ? 1.1 : Math.min(1.1, (now - start) / 1000)
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
        const width = Math.max(1, Math.round(canvas.clientWidth * dpr))
        if (canvas.width !== width || canvas.height !== width) {
          canvas.width = canvas.height = width
          gl.viewport(0, 0, width, width)
        }
        gl.uniform1f(age, elapsed)
        gl.uniform2f(origin, position[0], position[1])
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        if (elapsed < 1.1) raf = requestAnimationFrame(render)
      }
      render(start)
    }
    return () => {
      animate.current = null
      cancelAnimationFrame(raf)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    }
  }, [])
  useEffect(() => {
    animate.current?.(point, reduced)
  }, [pulse, point, reduced])
  function keyboard(e: KeyboardEvent<HTMLDivElement>) {
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      select((selected + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 3 : 1)) % 4)
    }
  }
  return (
    <div className="lab-chip-stage">
      <div className="lab-stage-caption">
        <span>
          <i /> GB205
        </span>
        <span>263 mm²</span>
      </div>
      <div className="lab-package">
        <div className="lab-package-pins" />
        <div
          className="lab-die"
          tabIndex={0}
          role="button"
          aria-label="芯片分区图。点击选择区域，或使用方向键切换模块。"
          onKeyDown={keyboard}
          onClick={(event) => {
            const uv = [
              event.nativeEvent.offsetX / event.currentTarget.clientWidth,
              event.nativeEvent.offsetY / event.currentTarget.clientHeight,
            ]
            const distances = chipRegions.map((r) => Math.hypot(r.point[0] - uv[0], r.point[1] - uv[1]))
            select(distances.indexOf(Math.min(...distances)), uv)
          }}
        >
          <canvas ref={die} aria-hidden="true" />
          <canvas ref={overlay} aria-hidden="true" />
          {!gpuPulse && !reduced && (
            <i
              key={pulse}
              className="lab-die-ripple"
              style={{ left: point[0] * 100 + '%', top: point[1] * 100 + '%' }}
            />
          )}
          <span
            className="lab-chip-probe"
            style={
              {
                '--probe-x': chipRegions[selected].point[0] * 100 + '%',
                '--probe-y': chipRegions[selected].point[1] * 100 + '%',
              } as CSSProperties
            }
          />
        </div>
      </div>
      <div className="lab-stage-caption lab-stage-caption-bottom">
        <span>TSMC 4N FinFET · 分区示意</span>
        <span>{chipRegions[selected].short}</span>
      </div>
    </div>
  )
}
