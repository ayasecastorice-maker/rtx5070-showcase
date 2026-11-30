import { useEffect, useRef } from 'react'
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { isSoftwareGPU, useShowcase } from '../state'
import { portableFrames } from './portableFrames'

export type FrameAnchor = { x: number; y: number; label?: string }
export type Sequence = {
  frames: readonly string[]
  /** One normalized image-space attachment point per frame, measured from the top left. */
  anchors?: readonly (FrameAnchor | null)[]
}

/** Configure before mounting React. All URLs are opt-in, relative to the app or absolute. */
export interface AssetAdapter {
  model?: { url: string; configureLoader?: (loader: GLTFLoader) => void }
  hero?: Sequence
  explode?: Sequence
}
let assets: AssetAdapter = {}
export function configureAssets(next: AssetAdapter) {
  assets = next
}
export function getAssets() {
  return assets
}

export function FrameSequence({
  sequence,
  mode,
  onFailure,
  onReady,
}: {
  sequence: Sequence
  mode: 'hero' | 'explode'
  onFailure: () => void
  onReady?: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ready = useRef(onReady)
  useEffect(() => {
    ready.current = onReady
  }, [onReady])
  const leader = useRef<SVGSVGElement>(null)
  const line = useRef<SVGPathElement>(null)
  const text = useRef<SVGTextElement>(null)

  useEffect(() => {
    const target = canvas.current
    const bundled = sequence === portableFrames[mode]
    const surface = bundled ? target?.parentElement : target
    if (!target || !surface || !sequence.frames.length) {
      onFailure()
      return
    }
    // On software GL the low-latency CPU raster avoids copying each new frame through SwiftShader.
    const context = target.getContext(
      '2d',
      bundled && isSoftwareGPU() ? { willReadFrequently: true, desynchronized: true } : undefined,
    )
    if (!context) {
      onFailure()
      return
    }
    const originalStyle = target.style.cssText
    const images = new Map<number, ImageBitmap>()
    const loading = new Map<number, AbortController>()
    let width = surface.clientWidth,
      height = surface.clientHeight
    let density = Math.min(window.devicePixelRatio || 1, 1.8)
    let sourceWidth = 0,
      sourceHeight = 0
    let drawX = 0,
      drawY = 0,
      drawWidth = 0,
      drawHeight = 0
    let imageWidth = 0,
      imageHeight = 0
    let desired = -1,
      displayed = -1,
      first = true,
      visible = true,
      disposed = false
    let previousPath = ''

    function paint() {
      if (!target || !context || !visible || disposed || !width || !height) return
      const frame = images.has(desired) ? desired : displayed
      const image = images.get(frame)
      if (!image) return
      const resize = sourceWidth !== image.width || sourceHeight !== image.height
      if (frame === displayed && !resize) return
      if (resize) {
        sourceWidth = image.width
        sourceHeight = image.height
        const scale = Math.min(width / sourceWidth, height / sourceHeight)
        imageWidth = sourceWidth * scale
        imageHeight = sourceHeight * scale
        const rasterWidth = bundled ? imageWidth : width
        const rasterHeight = bundled ? imageHeight : height
        if (bundled) {
          // Keep the backing store to the fitted artwork. Letterboxing is transparent DOM space.
          target.style.position = 'absolute'
          target.style.left = (width - imageWidth) / 2 + 'px'
          target.style.top = (height - imageHeight) / 2 + 'px'
          target.style.width = rasterWidth + 'px'
          target.style.height = rasterHeight + 'px'
        }
        const w = Math.max(1, Math.round(rasterWidth * density)),
          h = Math.max(1, Math.round(rasterHeight * density))
        if (target.width !== w || target.height !== h) {
          target.width = w
          target.height = h
        }
        // A bundled frame already covers the fitted canvas, including its
        // transparent pixels. Replace it in one pass when the backing store changes.
        context.globalCompositeOperation = bundled ? 'copy' : 'source-over'
        drawWidth = (imageWidth * w) / rasterWidth
        drawHeight = (imageHeight * h) / rasterHeight
        drawX = (w - drawWidth) / 2
        drawY = (h - drawHeight) / 2
      }
      if (!bundled) context.clearRect(0, 0, target.width, target.height)
      context.drawImage(image, drawX, drawY, drawWidth, drawHeight)
      displayed = frame
      if (first) {
        first = false
        ready.current?.()
      }

      const anchor = sequence.anchors?.[frame]
      const svg = leader.current
      if (svg) svg.style.visibility = anchor ? 'visible' : 'hidden'
      if (anchor && svg && line.current && text.current) {
        const x = width / 2 + (anchor.x - 0.5) * imageWidth
        const y = height / 2 + (anchor.y - 0.5) * imageHeight
        const dir = x > width * 0.54 ? -1 : 1
        const ex = Math.max(47, Math.min(width - 47, x + dir * (width < 490 ? 72 : 104)))
        const ey = Math.max(24, Math.min(height - 16, y - 34))
        // Keep the line and label on a small moving surface. Only edge clamping or a
        // change in direction alters the path itself; the pin stays at (120, 60).
        svg.style.transform = `translate3d(${x - 120}px,${y - 60}px,0)`
        const endX = Math.round((120 + ex - x) * 1000) / 1000
        const endY = Math.round((60 + ey - y) * 1000) / 1000
        const path = `M120,60 L${120 + dir * 26},${endY} H${endX}`
        if (path !== previousPath) {
          line.current.setAttribute('d', path)
          text.current.setAttribute('x', String(endX))
          text.current.setAttribute('y', String(endY - 6))
          text.current.setAttribute('text-anchor', dir > 0 ? 'end' : 'start')
          previousPath = path
        }
        if (text.current.textContent !== (anchor.label ?? '')) text.current.textContent = anchor.label ?? ''
      }
    }
    async function load(index: number) {
      if (index < 0 || index >= sequence.frames.length || images.has(index) || loading.has(index)) return
      const controller = new AbortController()
      loading.set(index, controller)
      try {
        const response = await fetch(sequence.frames[index], { signal: controller.signal })
        if (!response.ok) throw new Error('Frame unavailable')
        const image = await createImageBitmap(await response.blob())
        if (disposed || controller.signal.aborted || Math.abs(desired - index) > 3) {
          image.close()
          return
        }
        images.set(index, image)
        if (index === desired) paint()
      } catch {
        if (!disposed && !controller.signal.aborted && index === desired) onFailure()
      } finally {
        if (loading.get(index) === controller) loading.delete(index)
      }
    }
    function update() {
      if (disposed || !visible) return
      const state = useShowcase.getState()
      const t = mode === 'hero' ? (state.reducedMotion ? 0 : state.heroProgress) : state.explodeProgress
      const frame = Math.round(Math.max(0, Math.min(1, t)) * (sequence.frames.length - 1))
      if (frame === desired) return
      desired = frame
      for (const [i, ctrl] of loading) {
        if (Math.abs(i - frame) <= 3) continue
        ctrl.abort()
        loading.delete(i)
      }
      for (const [i, image] of images) {
        if (Math.abs(i - frame) <= 3 || i === displayed) continue
        image.close()
        images.delete(i)
      }
      for (const i of [frame, frame + 1, frame - 1]) void load(i)
      paint()
    }
    const unsubscribe = useShowcase.subscribe(update)
    const resize = new ResizeObserver(([entry]) => {
      const nextDensity = Math.min(window.devicePixelRatio || 1, 1.8)
      if (width === entry.contentRect.width && height === entry.contentRect.height && density === nextDensity)
        return
      width = entry.contentRect.width
      height = entry.contentRect.height
      density = nextDensity
      sourceWidth = 0
      paint()
    })
    resize.observe(surface)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) {
        update()
        paint()
      }
    })
    observer.observe(surface)
    update()
    return () => {
      disposed = true
      unsubscribe()
      resize.disconnect()
      observer.disconnect()
      for (const controller of loading.values()) controller.abort()
      for (const image of images.values()) image.close()
      if (bundled) target.style.cssText = originalStyle
    }
  }, [mode, sequence, onFailure])

  return (
    <>
      <canvas
        ref={canvas}
        aria-label="显卡离线渲染序列"
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
      {sequence.anchors && (
        <svg
          ref={leader}
          aria-hidden="true"
          width="240"
          height="90"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            pointerEvents: 'none',
            visibility: 'hidden',
            overflow: 'visible',
            willChange: 'transform',
          }}
        >
          <path ref={line} fill="none" stroke="#a8c57e" strokeWidth="1" />
          <circle cx="120" cy="60" r="3" fill="#a3ff12" />
          <text ref={text} fill="#d2d9c9" fontFamily="monospace" fontSize="10.5" />
        </svg>
      )}
    </>
  )
}
