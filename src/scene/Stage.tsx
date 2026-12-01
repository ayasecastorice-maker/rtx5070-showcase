import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from 'react'
import { configureGPU, isSoftwareGPU, useShowcase, type Quality } from '../state'
import { getAssets, FrameSequence } from './AssetAdapter'
import { portableFrames } from './portableFrames'
import DevicePoster from './DevicePoster'
import type { SceneMode, StudioPreset } from './shaders'

const WebGLStage = lazy(() => import('./WebGLStage'))
export type { SceneMode, StudioPreset } from './shaders'
export interface StageProps {
  mode: SceneMode
  preset?: StudioPreset
}
export type Leaders = {
  line: SVGPathElement | null
  dot: SVGCircleElement | null
  text: SVGTextElement | null
}
export interface WebGLProps {
  mode: SceneMode
  preset: StudioPreset
  quality: Quality
  visible: boolean
  ready: boolean
  reducedMotion: boolean
  leaders: RefObject<Leaders>
  hover: RefObject<{ x: number; y: number }>
  onReady: () => void
  onFailure: () => void
}

let graphics: boolean | undefined
function supportsWebGL() {
  if (graphics !== undefined) return graphics
  try {
    const test = document
      .createElement('canvas')
      .getContext('webgl2', { powerPreference: 'high-performance' })
    graphics = !!test
    if (test) {
      const info = test.getExtension('WEBGL_debug_renderer_info')
      configureGPU(String(test.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? test.RENDERER)))
    }
    test?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    graphics = false
  }
  return graphics
}

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFailure()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function Stage({ mode, preset = 'obsidian' }: StageProps) {
  const host = useRef<HTMLDivElement>(null)
  const leaders = useRef<Leaders>({ line: null, dot: null, text: null })
  const quality = useShowcase((s) => s.quality)
  const reducedMotion = useShowcase((s) => s.reducedMotion)
  const hover = useRef({ x: 0, y: 0 })
  const [near, setNear] = useState(mode === 'hero'),
    [visible, setVisible] = useState(mode === 'hero')
  const [failed, setFailed] = useState(false),
    [ready, setReady] = useState(false),
    [sequenceFailed, setSequenceFailed] = useState(false)
  const [capable, setCapable] = useState(false)
  useEffect(() => {
    const el = host.current
    if (!el) return
    let timeout: ReturnType<typeof setTimeout> | undefined
    const proximity = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timeout)
        if (e.isIntersecting) {
          setNear(true)
          setCapable(supportsWebGL())
        } else
          timeout = setTimeout(() => {
            setNear(false)
            setReady(false)
          }, 1000)
      },
      { rootMargin: '160px' },
    )
    const onScreen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    proximity.observe(el)
    onScreen.observe(el)
    return () => {
      clearTimeout(timeout)
      proximity.disconnect()
      onScreen.disconnect()
    }
  }, [])
  const onReady = useCallback(() => setReady(true), [])
  const onFailure = useCallback(() => {
    setFailed(true)
    setReady(false)
  }, [])
  const sequenceFailure = useCallback(() => setSequenceFailed(true), [])
  const assets = getAssets()
  const scrollMode = mode === 'hero' || mode === 'explode'
  const lite = quality === 'Lite'
  const bundled = scrollMode && !assets.model ? portableFrames[mode] : undefined
  const sequence =
    scrollMode && !sequenceFailed
      ? (assets[mode] ?? (lite || graphics === false || failed ? bundled : undefined))
      : undefined
  // The studio is a stationary, interactive inspection view. Even a software
  // WebGL2 driver can present the exact mesh there, drawing only on changes.
  const softwareView = mode !== 'studio' && lite && isSoftwareGPU() && !assets.model
  const renderWebGL = near && capable && !failed && !sequence && !softwareView
  const [firstFrame, setFirstFrame] = useState(false)
  const sequenceReady = useCallback(() => setFirstFrame(true), [])
  useEffect(() => {
    if (!renderWebGL) setReady(false)
  }, [renderWebGL])
  useEffect(() => {
    if (!near || !sequence) setFirstFrame(false)
  }, [near, sequence])
  const poster =
    mode === 'hero' && !assets.model && !assets.hero && !sequenceFailed
      ? portableFrames.hero?.frames[0]
      : undefined
  const showPoster = near && !ready && !(sequence && firstFrame)
  return (
    <div
      onPointerMove={(e) => {
        if (mode !== 'hero' || reducedMotion || e.pointerType === 'touch') return
        const b = e.currentTarget.getBoundingClientRect()
        hover.current = {
          x: ((e.clientX - b.left) / Math.max(1, b.width)) * 2 - 1,
          y: 1 - ((e.clientY - b.top) / Math.max(1, b.height)) * 2,
        }
      }}
      onPointerLeave={() => {
        hover.current = { x: 0, y: 0 }
      }}
      ref={host}
      className={`device-stage device-stage--${mode}`}
      data-renderer={sequence ? 'sequence' : ready ? 'webgl' : 'canvas'}
      style={{ position: 'relative', width: '100%', height: '100%', isolation: 'isolate' }}
    >
      {showPoster &&
        (poster ? (
          <img
            src={poster}
            alt="GeForce RTX 5070，石墨色 X 形外框与两侧竖向散热鳍片"
            fetchPriority="high"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              pointerEvents: 'none',
            }}
          />
        ) : (
          <DevicePoster mode={mode} preset={preset} />
        ))}
      {sequence && scrollMode && near && (
        <FrameSequence sequence={sequence} mode={mode} onFailure={sequenceFailure} onReady={sequenceReady} />
      )}
      {renderWebGL && (
        <SceneBoundary onFailure={onFailure}>
          <Suspense fallback={null}>
            <WebGLStage
              mode={mode}
              preset={preset}
              quality={quality}
              visible={visible}
              ready={ready}
              leaders={leaders}
              reducedMotion={reducedMotion}
              onReady={onReady}
              onFailure={onFailure}
              hover={hover}
            />
          </Suspense>
        </SceneBoundary>
      )}
      {mode === 'explode' && renderWebGL && ready && (
        <svg
          aria-hidden="true"
          width="100%"
          height="100%"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
        >
          <path
            ref={(e) => {
              leaders.current.line = e
            }}
            fill="none"
            stroke="#a8c57e"
            strokeWidth="1"
          />
          <circle
            ref={(e) => {
              leaders.current.dot = e
            }}
            r="3"
            fill="#a3ff12"
          />
          <text
            ref={(e) => {
              leaders.current.text = e
            }}
            fill="#d2d9c9"
            fontFamily="monospace"
            fontSize="10.5"
          />
        </svg>
      )}
    </div>
  )
}
