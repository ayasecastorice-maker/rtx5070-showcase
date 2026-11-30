import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { motion } from 'framer-motion'
import raster from './art/gallery-raster.webp'
import traced from './art/gallery-rt.webp'

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const spring = { type: 'spring' as const, stiffness: 280, damping: 28, mass: 1 }

/** Run instrument RAFs only while the canvas is both on screen and in a visible tab. */
function runInstrument(
  canvas: HTMLCanvasElement,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, now: number) => boolean,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return { redraw: () => {}, dispose: () => {} }
  let visible = false,
    frame = 0,
    width = 1,
    height = 1
  const render = (now: number) => {
    frame = 0
    if (!visible || document.hidden) return
    if (draw(ctx, width, height, now)) frame = requestAnimationFrame(render)
  }
  const redraw = () => {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render)
  }
  const measure = () => {
    const rect = canvas.getBoundingClientRect(),
      dpr = Math.min(window.devicePixelRatio || 1, 1.75)
    width = Math.max(1, rect.width)
    height = Math.max(1, rect.height)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    redraw()
  }
  const resize = new ResizeObserver(measure)
  resize.observe(canvas)
  const watch = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    redraw()
  })
  watch.observe(canvas)
  document.addEventListener('visibilitychange', redraw)
  measure()
  return {
    redraw,
    dispose: () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      resize.disconnect()
      document.removeEventListener('visibilitychange', redraw)
    },
  }
}

export function Comparison() {
  const [split, setSplit] = useState(50),
    [zoom, setZoom] = useState(false)
  const [point, setPoint] = useState({ x: 50, y: 50, w: 0, h: 0 })
  const [hover, setHover] = useState(false)
  const frame = useRef<HTMLDivElement>(null),
    dragging = useRef(false)
  const move = (event: PointerEvent<HTMLDivElement>, change = false) => {
    const box = event.currentTarget.getBoundingClientRect(),
      x = clamp(((event.clientX - box.left) / box.width) * 100, 0, 100),
      y = clamp(((event.clientY - box.top) / box.height) * 100, 0, 100)
    if (change || dragging.current) setSplit(x)
    if (zoom) {
      setPoint({ x, y, w: box.width, h: box.height })
      setHover(true)
    }
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const values: Record<string, number> = {
      ArrowLeft: split - 1,
      ArrowRight: split + 1,
      PageDown: split - 10,
      PageUp: split + 10,
      Home: 0,
      End: 100,
    }
    if (e.key in values) {
      e.preventDefault()
      setSplit(clamp(values[e.key], 0, 100))
    }
  }
  const diameter = Math.max(90, Math.min(160, point.w * 0.23))
  const lensX = (point.x / 100) * point.w,
    lensY = (point.y / 100) * point.h
  const magnify = {
    width: diameter,
    height: diameter,
    left: clamp(lensX, diameter / 2, point.w - diameter / 2),
    top: clamp(lensY, diameter / 2, point.h - diameter / 2),
  } as CSSProperties
  const bg = {
    backgroundSize: `${point.w * 3}px ${point.h * 3}px`,
    backgroundPosition: `${diameter / 2 - lensX * 3}px ${diameter / 2 - lensY * 3}px`,
  }
  return (
    <div className="lab-comparison">
      <div className="lab-tool-heading">
        <h3>光线重建对比</h3>
        <button
          className="lab-switch"
          type="button"
          aria-pressed={zoom}
          onClick={() => {
            if (!zoom && frame.current) {
              const { width: w, height: h } = frame.current.getBoundingClientRect()
              setPoint({ x: split, y: 50, w, h })
              setHover(true)
            }
            setZoom(!zoom)
          }}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="8.8" cy="8.8" r="5.5" />
            <path d="m13 13 4 4M6 9h5m-2.5-2.5v5" />
          </svg>
          3× 放大镜
        </button>
      </div>
      <div
        ref={frame}
        className="lab-compare-frame"
        tabIndex={0}
        role="slider"
        aria-label="RTX Off 与 RTX On 的画面对比分界"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        aria-valuetext={`原生渲染占 ${Math.round(split)}%`}
        onKeyDown={key}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e, true)
          e.currentTarget.focus({ preventScroll: true })
        }}
        onPointerMove={(e) => move(e)}
        onPointerEnter={(e) => {
          if (zoom) move(e)
        }}
        onPointerLeave={() => setHover(false)}
        onPointerUp={() => {
          dragging.current = false
        }}
        onLostPointerCapture={() => {
          dragging.current = false
        }}
      >
        <img
          loading="lazy"
          decoding="async"
          src={traced}
          alt="镜面球形装置与地面反射四周的条形灯光"
          draggable={false}
        />
        <img
          loading="lazy"
          decoding="async"
          className="lab-compare-left"
          src={raster}
          alt=""
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          draggable={false}
        />
        <div className="lab-compare-tags">
          <span>RTX OFF</span>
          <span>
            <i />
            RTX ON · DLSS 4
          </span>
        </div>
        <span className="lab-divider" style={{ left: split + '%' }}>
          <b aria-hidden="true">‹ ›</b>
        </span>
        {zoom && hover && point.w > 0 && (
          <div className="lab-lens" style={magnify}>
            <i style={{ ...bg, backgroundImage: `url(${traced})` }} />
            <i
              style={{
                ...bg,
                backgroundImage: `url(${raster})`,
                clipPath: `inset(0 ${diameter - clamp(diameter / 2 + ((split / 100) * point.w - lensX) * 3, 0, diameter)}px 0 0)`,
              }}
            />
            <b>3×</b>
          </div>
        )}
      </div>
      <p className="lab-footnote">拖动分界线查看镜面与地面的反射。两幅图为同机位的本地渲染示意。</p>
    </div>
  )
}

export function FrameStream({ reduced }: { reduced: boolean }) {
  const [factor, setFactor] = useState(4)
  const graph = useRef<HTMLCanvasElement>(null),
    read = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    const canvas = graph.current
    if (!canvas) return
    const instrument = runInstrument(canvas, (c, w, h, now) => {
      const t = reduced ? 0 : now / 1000
      c.clearRect(0, 0, w, h)
      const gap = Math.max(16, Math.min(w / 23, 31)),
        segment = gap * 0.7,
        offset = reduced ? 0 : (t * 34) % (gap * factor)
      c.font = '10px ui-monospace,monospace'
      c.fillStyle = '#a5aaa4'
      c.fillText('原生帧', 0, 14)
      c.fillText('DLSS 4', 0, 50)
      c.lineWidth = 1
      for (let row = 0; row < 2; row++) {
        const y = 23 + row * 36
        c.fillStyle = '#292c28'
        c.fillRect(0, y + 4, w, 1)
        for (let index = 0; index < Math.ceil(w / gap) + factor + 1; index++) {
          const native = index % factor === 0,
            x = index * gap - offset
          if (!row && !native) continue
          c.fillStyle = native ? '#e5e9df' : '#a3ff12'
          c.fillRect(x, y, segment, 9)
        }
      }
      const bottom = h - 7
      c.strokeStyle = '#32372e'
      c.beginPath()
      c.moveTo(0, bottom)
      c.lineTo(w, bottom)
      c.stroke()
      const fps = (s: number) =>
        37.5 + Math.sin(s * 0.81) * 2.1 + Math.sin(s * 2.1) * 0.78 + Math.sin(s * 4.2) * 0.4
      const yy = (value: number) => bottom - (value / 170) * Math.max(16, h - 88)
      for (let row = 0; row < 2; row++) {
        c.beginPath()
        c.strokeStyle = row ? '#a3ff12' : '#a2a69d'
        c.lineWidth = row ? 1.8 : 1
        for (let x = 0; x <= w; x += 2) {
          const py = yy(fps(t - ((w - x) / w) * 9) * (row ? factor : 1))
          if (!x) c.moveTo(x, py)
          else c.lineTo(x, py)
        }
        c.stroke()
      }
      const next = `${Math.round(fps(t) * factor)} FPS`
      if (read.current && read.current.textContent !== next) read.current.textContent = next
      return !reduced
    })
    return instrument.dispose
  }, [factor, reduced])
  return (
    <div className="lab-instrument">
      <div className="lab-tool-heading">
        <h3>多帧生成</h3>
        <span className="lab-mono">模拟帧流</span>
      </div>
      <p>每个原生帧之间插入 {factor - 1} 个 AI 生成帧。</p>
      <div className="lab-fps">
        <output ref={read}>150 FPS</output>
        <div className="lab-choice" aria-label="帧生成倍率">
          {[2, 3, 4].map((v) => (
            <button key={v} aria-pressed={factor === v} onClick={() => setFactor(v)}>
              {v}×
            </button>
          ))}
        </div>
      </div>
      <canvas
        ref={graph}
        className="lab-frame-canvas"
        aria-label="白色为原生帧，绿色为 AI 帧，下方为两轨模拟帧率曲线"
      />
    </div>
  )
}

const metrics = [
  {
    name: '3DMark 综合',
    ratio: 1.31,
    delta: '最高约 +31%',
    note: '按评测中的 Speed Way 子项绘制，RTX 5070 FE 为 5,869 分，RTX 4070 为 4,477 分。',
  },
  {
    name: 'LuxMark 光追',
    ratio: 1.2,
    delta: '约 +10%–20%',
    note: 'RTX 5070 FE 相对 RTX 4070 在 Hall 场景领先约 10%，Food 场景约 20%。条形图显示 Food。',
  },
  {
    name: '显存带宽',
    ratio: 1.33,
    delta: '约 +33%',
    note: '比较理论带宽，RTX 5070 FE 为 672–675 GB/s，RTX 4070 为 504 GB/s。',
  },
]

export function Benchmark({ reduced }: { reduced: boolean }) {
  const [metric, setMetric] = useState(0),
    [baseline, setBaseline] = useState('4070')
  const m = metrics[metric],
    base = baseline === '4070' ? 1 : m.ratio
  return (
    <div className="lab-instrument">
      <div className="lab-tool-heading">
        <h3>性能对照</h3>
        <label className="lab-select">
          基准{' '}
          <select aria-label="比较基准显卡" value={baseline} onChange={(e) => setBaseline(e.target.value)}>
            <option value="4070">RTX 4070</option>
            <option value="5070">RTX 5070</option>
          </select>
        </label>
      </div>
      <div className="lab-choice lab-bench-tabs" aria-label="性能比较项目">
        {metrics.map((v, i) => (
          <button key={v.name} aria-pressed={metric === i} onClick={() => setMetric(i)}>
            {v.name}
          </button>
        ))}
      </div>
      <strong className="lab-benchmark-value">{m.delta}</strong>
      {['RTX 5070', 'RTX 4070'].map((name, i) => {
        const score = (i === 0 ? m.ratio : 1) / base
        return (
          <div className={'lab-bar lab-bar-' + i} key={name}>
            <div>
              <span>{name}</span>
              <span>{score.toFixed(2)}×</span>
            </div>
            <div>
              <motion.i
                initial={false}
                animate={{ scaleX: score / 1.4 }}
                transition={reduced ? { duration: 0 } : spring}
              />
            </div>
          </div>
        )
      })}
      <p className="lab-footnote">
        {m.note}{' '}
        <a
          href="https://www.storagereview.com/review/nvidia-geforce-rtx-5070-founders-edition-ai-on-a-budget"
          target="_blank"
          rel="noreferrer"
        >
          StorageReview 评测 ↗
        </a>{' '}
        ·{' '}
        <a
          href="https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/#specs"
          target="_blank"
          rel="noreferrer"
        >
          NVIDIA 规格 ↗
        </a>
      </p>
    </div>
  )
}

type Sample = { time: number; x: number; y: number }
export function ReflexPad({ reduced }: { reduced: boolean }) {
  const [low, setLow] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    output = useRef<HTMLOutputElement>(null)
  const cursor = useRef({ x: 0.46, y: 0.56 }),
    redraw = useRef<() => void>(() => {}),
    settings = useRef({ low, reduced })
  useEffect(() => {
    settings.current = { low, reduced }
    redraw.current()
  }, [low, reduced])
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let samples: Sample[] = []
    let lastDraw = 0
    const instrument = runInstrument(el, (c, w, h, now) => {
      const { low, reduced } = settings.current
      const t = reduced ? 0 : now / 1000,
        x = cursor.current.x * w,
        y = cursor.current.y * h
      if (now - lastDraw > 180 || !samples.length) {
        const old = samples.at(-1) ?? { x, y }
        samples = [
          { x: old.x, y: old.y, time: now - 140 },
          { x: old.x, y: old.y, time: now - 0.1 },
        ]
      }
      lastDraw = now
      samples.push({ x, y, time: now })
      while (samples.length > 2 && samples[1].time < now - 115) samples.shift()
      const at = (time: number) => {
        const index = samples.findIndex((p) => p.time >= time)
        if (index <= 0) return index < 0 ? samples[samples.length - 1] : samples[0]
        const a = samples[index - 1],
          b = samples[index],
          mix = (time - a.time) / Math.max(1, b.time - a.time)
        return { x: a.x + (b.x - a.x) * mix, y: a.y + (b.y - a.y) * mix, time }
      }
      c.clearRect(0, 0, w, h)
      c.strokeStyle = 'rgba(154,182,149,.12)'
      c.lineWidth = 1
      c.beginPath()
      for (let gx = (w / 2) % 38; gx < w; gx += 38) {
        c.moveTo(gx, 0)
        c.lineTo(gx, h)
      }
      for (let gy = (h / 2) % 38; gy < h; gy += 38) {
        c.moveTo(0, gy)
        c.lineTo(w, gy)
      }
      c.stroke()
      const tx = w * (0.5 + 0.26 * Math.sin(t * 0.83)),
        ty = h * (0.5 + 0.25 * Math.sin(t * 1.37 + 0.09)),
        radius = clamp(w * 0.035, 15, 27)
      const delay = low ? 0 : 45,
        pos = at(now - delay)
      const onTarget = Math.hypot(pos.x - tx, pos.y - ty) < radius
      c.save()
      c.translate(tx, ty)
      c.strokeStyle = onTarget ? '#e7ffad' : '#a3ff12'
      c.lineWidth = 2
      c.shadowColor = '#94ff0e'
      c.shadowBlur = onTarget ? 16 : 5
      c.beginPath()
      c.arc(0, 0, radius, 0, Math.PI * 2)
      c.stroke()
      c.shadowBlur = 0
      c.globalAlpha = 0.35
      c.beginPath()
      c.arc(0, 0, radius + 7, 0, Math.PI * 2)
      c.stroke()
      c.globalAlpha = 1
      c.fillStyle = '#a3ff12'
      c.fillRect(-2, -2, 4, 4)
      c.restore()
      const cross = (cx: number, cy: number, alpha: number) => {
        c.strokeStyle = `rgba(245,245,247,${alpha})`
        c.lineWidth = 1.5
        c.beginPath()
        c.moveTo(cx - 13, cy)
        c.lineTo(cx - 4, cy)
        c.moveTo(cx + 4, cy)
        c.lineTo(cx + 13, cy)
        c.moveTo(cx, cy - 13)
        c.lineTo(cx, cy - 4)
        c.moveTo(cx, cy + 4)
        c.lineTo(cx, cy + 13)
        c.stroke()
      }
      if (!low) {
        for (let step = 3; step >= 1; step--) {
          const p = at(now - delay - step * 12)
          cross(p.x, p.y, 0.11 - 0.017 * step)
        }
      }
      cross(pos.x, pos.y, 1)
      const latency = Math.round(now - pos.time)
      const next = `${low ? 0 : Math.min(45, latency)} ms`
      if (output.current && output.current.textContent !== next) output.current.textContent = next
      const settling = samples.slice(0, -1).some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) > 1)
      return !reduced || settling
    })
    redraw.current = instrument.redraw
    return () => {
      instrument.dispose()
      redraw.current = () => {}
    }
  }, [])
  const pointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    cursor.current = {
      x: clamp((e.clientX - box.left) / box.width, 0, 1),
      y: clamp((e.clientY - box.top) / box.height, 0, 1),
    }
    redraw.current()
  }
  return (
    <div className="lab-reflex">
      <div className="lab-reflex-top">
        <div className="lab-choice" aria-label="模拟渲染管线">
          {[false, true].map((mode, i) => (
            <button key={i} aria-pressed={low === mode} onClick={() => setLow(mode)}>
              {mode ? 'Reflex 2 + Frame Warp' : '常规渲染管线'}
            </button>
          ))}
        </div>
        <div className="lab-readout">
          模拟附加延迟 <output ref={output}>{low ? 0 : 45} ms</output>
        </div>
      </div>
      <div className="lab-reflex-screen">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="移动指针或用方向键移动白色准星，追踪绿色圆环。"
          onPointerDown={pointer}
          onPointerMove={pointer}
          onKeyDown={(e) => {
            const dirs: Record<string, number[]> = {
              ArrowLeft: [-0.04, 0],
              ArrowRight: [0.04, 0],
              ArrowUp: [0, -0.04],
              ArrowDown: [0, 0.04],
            }
            if (dirs[e.key]) {
              e.preventDefault()
              const [dx, dy] = dirs[e.key]
              cursor.current = {
                x: clamp(cursor.current.x + dx, 0, 1),
                y: clamp(cursor.current.y + dy, 0, 1),
              }
              redraw.current()
            }
          }}
        />
        <span className="lab-reflex-legend">
          <i />
          目标环
          <span />
          游标
        </span>
      </div>
      <p className="lab-footnote">
        移动鼠标、触摸或使用方向键追踪绿环。两种模式的设定差值为 45 ms，读数仅显示体验舱添加的延迟。
      </p>
    </div>
  )
}
