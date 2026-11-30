import { useEffect, useRef } from 'react'

type ArtworkType = 'landscape' | 'city' | 'wave'

function noise(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function ridge(x: number, layer: number) {
  const seed = layer * 1.73
  return (
    Math.sin(x * 4.7 + seed) * 0.095 +
    Math.sin(x * 15.4 + seed) * 0.05 +
    Math.sin(x * 38.4 + seed * 2.7) * 0.021 +
    Math.sin(x * 79 + seed) * 0.007
  )
}

function landscape(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, w * 0.5, h)
  sky.addColorStop(0, '#1c2f40')
  sky.addColorStop(0.44, '#74858f')
  sky.addColorStop(0.77, '#d7ac8c')
  sky.addColorStop(1, '#484454')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const sun = ctx.createRadialGradient(w * 0.77, h * 0.37, 1, w * 0.77, h * 0.37, w * 0.19)
  sun.addColorStop(0, '#fff5c9')
  sun.addColorStop(0.08, '#f4cca5')
  sun.addColorStop(0.1, '#e5b78c77')
  sun.addColorStop(1, '#ffc49500')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, w, h)
  const colors = ['#818695', '#697581', '#545e71', '#374759', '#1a2c38']
  for (let k = 0; k < colors.length; k++) {
    ctx.fillStyle = colors[k]
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x++) {
      ctx.lineTo(x, h * (0.43 + k * 0.088 - ridge(x / w, k + 1)))
    }
    ctx.lineTo(w, h)
    ctx.fill()
    for (let j = 0; j < Math.ceil(w * 0.38); j++) {
      const x = noise(j, k + 1) * w
      const y = h * (0.43 + k * 0.088 - ridge(x / w, k + 1))
      const fall = h * (0.011 + 0.15 * noise(k + 3, j))
      ctx.strokeStyle = `rgba(222,229,219,${0.02 + noise(j * 2, k) * 0.11})`
      ctx.beginPath()
      ctx.moveTo(x, y + 1)
      ctx.lineTo(x + fall * 0.22, y + fall * 0.4)
      ctx.lineTo(x + fall * 0.16, y + fall)
      ctx.stroke()
    }
  }
}

function city(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#0c142c')
  sky.addColorStop(0.52, '#65628c')
  sky.addColorStop(0.74, '#db9992')
  sky.addColorStop(1, '#181923')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const horizon = h * 0.79
  const glow = ctx.createRadialGradient(w * 0.56, horizon, 2, w * 0.56, horizon, w * 0.65)
  glow.addColorStop(0, '#fce0be99')
  glow.addColorStop(1, '#a68ae900')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  for (let k = 0; k < 3; k++) {
    const block = w / (34 - k * 7)
    for (let i = -1; i < w / block; i++) {
      const center = Math.abs((i * block) / w - 0.53)
      const height = h * (0.04 + noise(k + 12, i + 2) * (0.19 + k * 0.07) + center * 0.6)
      const top = horizon - height
      const x = i * block
      const bw = block * (0.68 + 0.55 * noise(i, k + 14))
      ctx.fillStyle = ['#71667c', '#3a3b55', '#182332'][k]
      ctx.fillRect(x, top, bw, height)
      ctx.fillStyle = ['#a08b98', '#51516d', '#39404f'][k]
      ctx.fillRect(x, top, bw * 0.19, height)
      for (let wy = top + 6; wy < horizon; wy += Math.max(4, h / 46)) {
        for (let wx = x + bw * 0.23; wx < x + bw - 1; wx += Math.max(3, bw / 6)) {
          if (noise(wx, wy) > 0.58) {
            ctx.fillStyle = noise(wy, wx) > 0.55 ? '#cca59f' : '#80a4b0'
            ctx.fillRect(wx, wy, Math.max(1, bw * 0.071), Math.max(1, h * 0.005))
          }
        }
      }
    }
  }
  const water = ctx.createLinearGradient(0, horizon, 0, h)
  water.addColorStop(0, '#88839a')
  water.addColorStop(1, '#18242f')
  ctx.fillStyle = water
  ctx.fillRect(0, horizon, w, h - horizon)
  for (let i = 0; i < 560; i++) {
    const x = w * noise(i, 1)
    const y = horizon + (h - horizon) * noise(i, 2)
    ctx.fillStyle = `rgba(220,183,171,${noise(i, 3) * 0.42})`
    ctx.fillRect(x, y, 1 + noise(i, 4) * w * 0.025, 1)
  }
}

export default function CreatorArtwork({ type, active = false }: { type: ArtworkType; active?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)
  const redraw = useRef<() => void>(() => {})
  useEffect(() => {
    activeRef.current = active
    redraw.current()
  }, [active])

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let requested = 0
    let visible = false
    let t = 0
    let last = 0
    let denoise = 0
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const drawWave = (now: number) => {
      const w = canvas.width,
        h = canvas.height
      const delta = Math.min(50, now - (last || now))
      last = now
      if (!preference.matches) t += delta / 1000
      const target = activeRef.current ? 1 : 0
      denoise = preference.matches ? target : denoise + (target - denoise) * Math.min(1, delta / 110)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = '#182028'
      for (let y = 1; y < h; y += Math.max(8, h / 9)) ctx.fillRect(0, y, w, 0.7)
      for (let x = 0; x < w; x += Math.max(9, w / 22)) ctx.fillRect(x, 0, 0.7, h)
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath()
        ctx.strokeStyle = layer ? '#a4f564' : '#6f7b8a77'
        ctx.lineWidth = layer ? Math.max(1.3, w / 225) : 1
        for (let x = 0; x <= w; x += 1.5) {
          const p = x / w
          const a = 2 * Math.PI * (p * 2.8 - t * 0.26)
          const signal = Math.sin(a) * (0.09 + Math.sin(p * Math.PI) ** 2 * 0.2)
          const hiss = (Math.sin(a * 7.77) * Math.sin(a * 4.17) + Math.sin(a * 13.23)) * 0.073
          const y = h * (0.5 + signal + hiss * (layer ? 1 - denoise : 0.8))
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      if (visible && !preference.matches) requested = requestAnimationFrame(drawWave)
    }
    const render = () => {
      if (!visible) return
      const { width, height } = canvas.getBoundingClientRect()
      if (!width || !height) return
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const w = canvas.width,
        h = canvas.height
      if (type === 'landscape') landscape(ctx, w, h)
      if (type === 'city') city(ctx, w, h)
      if (type === 'wave') {
        cancelAnimationFrame(requested)
        drawWave(performance.now())
      }
    }
    const size = new ResizeObserver(render)
    size.observe(canvas)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      cancelAnimationFrame(requested)
      if (visible) render()
    })
    observer.observe(canvas)
    const change = () => render()
    preference.addEventListener('change', change)
    redraw.current = () => {
      if (type === 'wave' && preference.matches) render()
    }
    return () => {
      redraw.current = () => {}
      size.disconnect()
      observer.disconnect()
      preference.removeEventListener('change', change)
      cancelAnimationFrame(requested)
    }
  }, [type])
  return <canvas aria-hidden="true" className="col-art-canvas" ref={ref} />
}

export function DenoiseTexture() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const data = ctx.createImageData(160, 104)
    for (let i = 0; i < data.data.length; i += 4) {
      const v = Math.round(noise(i, 7) * 255)
      data.data.set([v, Math.min(255, v * 1.1), Math.min(255, v * 1.2), 255], i)
    }
    ctx.putImageData(data, 0, 0)
  }, [])
  return <canvas ref={ref} width={160} height={104} className="col-noise" aria-hidden="true" />
}
