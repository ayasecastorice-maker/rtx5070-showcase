import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { qualities, useShowcase } from './state'
import { toggleSound } from './audio'

export const official = 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/'
const links = [
  ['overview', '概览'],
  ['explode', '爆炸拆解'],
  ['architecture', 'Blackwell 架构'],
  ['thermal', '散热仿真'],
  ['dlss', 'DLSS 4'],
  ['specs', '技术规格'],
]

export function NvidiaMark() {
  return (
    <svg className="brand-eye" viewBox="0 0 42 30" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M15.2 2.1h23.6v25.8H15.2v-3.6c-5.2-1.1-10.4-4.5-14-10.1 3.7-5.5 9.2-8.5 14-9.1V2.1zm0 5.5c-4.3.8-8.5 3-11.1 6.7 2.5 3.9 6.9 6.8 11.1 7.6v-2.6c-3.3-.8-5.6-2.7-7.3-5.1 1.7-2.7 4.5-4.2 7.3-4.8V7.6zm0 4.1v5.1c-1.7-.6-3.1-1.5-4.2-2.7 1.3-1.3 2.9-2.1 4.2-2.4zm0 12.6c7.6 1.7 14.4-.8 20.4-6l-3.1-2.1c-5.2 4.7-11.4 7-17.3 5.7v2.4zm0-14.9c5.6-1 10.5.8 14.4 4.8-3.9 4.1-8.6 6.4-14.4 5.1v-2.5c3 .9 7.1.5 9.9-2.3-2.5-2.9-6-3.7-9.9-2.8V9.4zm0-4.3c8.1-1.2 14.2 1.7 19.5 6.7l-2.7 2.1c-4.6-4.7-10.2-7.3-16.8-6.3V5.1z"
      />
    </svg>
  )
}
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    external: (
      <>
        <path d="M7 17 17 7M8 7h9v9" />
      </>
    ),
    next: (
      <>
        <path d="M4 12h15M13 6l6 6-6 6" />
      </>
    ),
    down: (
      <>
        <path d="M12 4v15m-6-6 6 6 6-6" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    volume: (
      <>
        <path d="m3 9 4.5 0L13 5v14l-5.5-4H3zM16 8c2.2 1.9 2.2 6.1 0 8m3-11c4 3.8 4 10.2 0 14" />
      </>
    ),
    mute: (
      <>
        <path d="m3 9 4.5 0L13 5v14l-5.5-4H3zM17 10l4 4m0-4-4 4" />
      </>
    ),
    levels: (
      <>
        <path d="M5 18v-5m5 5V9m5 9V5m5 13V2" />
      </>
    ),
    orbit: (
      <>
        <ellipse cx="12" cy="12" rx="10" ry="4.3" transform="rotate(-26 12 12)" />
        <circle cx="12" cy="12" r="6.8" />
        <circle cx="20.3" cy="7" r="1.4" fill="currentColor" />
      </>
    ),
    chip: (
      <>
        <rect x="6" y="6" width="12" height="12" rx="1.5" />
        <rect x="9" y="9" width="6" height="6" />
        <path d="M8 2v4m4-4v4m4-4v4m-8 12v4m4-4v4m4-4v4M2 8h4m-4 4h4m-4 4h4m12-8h4m-4 4h4m-4 4h4" />
      </>
    ),
    memory: (
      <>
        <path d="M2 7h20v11H2zM5 10h3v4H5zm6 0h3v4h-3zm6 0h2v4h-2zM5 18v3m3-3v3m3-3v3m4-3v3m3-3v3" />
      </>
    ),
    tensor: (
      <>
        <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5v5l-4.5 2.7-4.5-2.7v-5l9-5" />
      </>
    ),
    power: (
      <>
        <path d="m14 2-10 12h7l-1 8 10-13h-7z" />
      </>
    ),
    menu: <path d="M3 7h18M3 12h18M3 17h18" />,
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <ellipse cx="12" cy="12" rx="4" ry="9" />
        <path d="M3 12h18" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5m-18 4 9 5 9-5" />
      </>
    ),
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

export default function Navigation() {
  const quality = useShowcase((s) => s.quality)
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.quality = quality
    return () => { delete root.dataset.quality }
  }, [quality])
  const setQuality = useShowcase((s) => s.setQuality)
  const sound = useShowcase((s) => s.sound)
  const section = useShowcase((s) => s.section)
  const [panel, setPanel] = useState<'quality' | 'menu' | null>(null)
  const [audioError, setAudioError] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const qualityButton = useRef<HTMLButtonElement>(null)
  const active =
    ({ reflex: 'dlss', creators: 'dlss', studio: 'specs' } as Record<string, string>)[section] || section
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!nav.current?.contains(e.target as Node)) setPanel(null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panel) {
        ;(panel === 'menu' ? menuButton : qualityButton).current?.focus()
        setPanel(null)
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [panel])
  return (
    <>
      <a className="skip-link" href="#main">
        跳到产品展示
      </a>
      <header className="masthead">
        <div className="site-width masthead-inner">
          <a className="brand" href="#overview" aria-label="NVIDIA GeForce 产品概览">
            <NvidiaMark />
            <b>NVIDIA</b>
          </a>
          <span className="masthead-divider" />
          <span className="family">GEFORCE</span>
          <a className="global-link" href={official} target="_blank" rel="noreferrer">
            NVIDIA 官网 <Icon name="external" size={14} />
          </a>
        </div>
      </header>
      <nav className="product-nav" aria-label="产品导航" ref={nav}>
        <div className="site-width product-nav-inner">
          <a className="nav-title" href="#overview">
            GeForce RTX 5070
          </a>
          <div className="chapter-nav">
            {links.map(([id, label]) => (
              <a
                key={id}
                href={'#' + id}
                className={active === id ? 'selected' : ''}
                aria-current={active === id ? 'location' : undefined}
              >
                {label}
              </a>
            ))}
          </div>
          <div className="nav-actions">
            <div className="quality-wrap">
              <button
                ref={qualityButton}
                className="quality-trigger"
                aria-label={'画质：' + quality}
                aria-expanded={panel === 'quality'}
                onClick={() => setPanel(panel === 'quality' ? null : 'quality')}
              >
                <Icon name="levels" size={13} />
                <span>{quality}</span>
                <Icon name="chevron" size={11} />
              </button>
              {panel === 'quality' && (
                <div className="nav-popover quality-choices" role="group" aria-label="画质设置">
                  <strong>渲染画质</strong>
                  {qualities.map((value, i) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={value === quality}
                      onClick={() => {
                        setQuality(value)
                        setPanel(null)
                        qualityButton.current?.focus()
                      }}
                    >
                      <span>
                        {value} <small>{['超高', '均衡', '轻量'][i]}</small>
                      </span>
                      <i>{value === quality ? '✓' : ''}</i>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              className="audio-toggle"
              aria-label={sound ? '关闭空间音效' : '开启空间音效'}
              aria-pressed={sound}
              onClick={() => {
                void toggleSound().catch(() => setAudioError(true))
              }}
              title={sound ? '关闭音效' : '开启音效'}
            >
              <Icon name={sound ? 'volume' : 'mute'} size={17} />
            </button>
            <a className="price-pill" href="#studio">
              $549 起 <Icon name="external" size={13} />
            </a>
            <button
              ref={menuButton}
              className="menu-toggle"
              aria-label="章节导航"
              aria-expanded={panel === 'menu'}
              onClick={() => setPanel(panel === 'menu' ? null : 'menu')}
            >
              <Icon name="menu" />
            </button>
          </div>
          {audioError && (
            <button className="nav-popover sound-error" onClick={() => setAudioError(false)}>
              浏览器未能启用音频。点击关闭
            </button>
          )}
          {panel === 'menu' && (
            <div className="nav-popover mobile-links">
              {links.map(([id, label]) => (
                <a key={id} href={'#' + id} onClick={() => setPanel(null)}>
                  {label}
                </a>
              ))}
            </div>
          )}
        </div>
        <span className="progress-track">
          <i className="progress-fill" />
        </span>
      </nav>
    </>
  )
}
