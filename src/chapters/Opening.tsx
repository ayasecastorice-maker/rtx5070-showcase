import { useEffect, useState } from 'react'
import Stage from '../scene/Stage'
import { Icon } from '../navigation'
import { useShowcase } from '../state'
import { jumpTo } from '../scroll'

const stats = [
  { icon: 'chip', label: 'CUDA 核心', value: '6,144', unit: '', href: 'architecture' },
  { icon: 'memory', label: 'GDDR7 显存', value: '12', unit: 'GB', href: 'specs' },
  { icon: 'tensor', label: 'AI 算力', value: '988', unit: 'TOPS', href: 'architecture' },
  { icon: 'power', label: '整卡功耗', value: '250', unit: 'W', href: 'thermal' },
]
const layers = [
  {
    start: 0,
    name: '一体化金属外框',
    en: 'ANODIZED FRAME',
    value: '242 × 112',
    unit: 'mm',
    text: '石墨灰阳极氧化外框与背板向两侧剥离，露出紧凑双槽机身的支撑结构。',
  },
  {
    start: 0.18,
    name: '双轴流散热总成',
    en: 'FLOW-THROUGH COOLER',
    value: '250',
    unit: 'W TGP',
    text: '双风扇、黑化鳍片与热管分层展开。GPU 温控上限为 85 °C，建议系统电源为 650 W。',
  },
  {
    start: 0.38,
    name: 'GDDR7 显存阵列',
    en: 'MEMORY ARRAY',
    value: '675',
    unit: 'GB/s',
    text: '12 GB GDDR7 颗粒环绕核心，192-bit 位宽与 28 Gbps 速率提供 672–675 GB/s 显存带宽。',
  },
  {
    start: 0.6,
    name: 'GB205 核心裸晶',
    en: 'BLACKWELL DIE',
    value: '263',
    unit: 'mm²',
    text: '护盖淡出，核心裸晶进入视野。TSMC 4N FinFET 工艺与 PCI Express 5.0 总线共同支撑 Blackwell 架构。',
  },
  {
    start: 0.82,
    name: '整卡精密重组',
    en: 'FINAL ASSEMBLY',
    value: '2',
    unit: '槽',
    text: '裸晶、主板、散热总成与外框依次归位，重新组成 Founders Edition。',
  },
]

export function Preloader() {
  const [visible, setVisible] = useState(() => {
    try {
      return !sessionStorage.getItem('5070.opened') && !location.hash && !useShowcase.getState().reducedMotion
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!visible) return
    try {
      sessionStorage.setItem('5070.opened', '1')
    } catch {
      /* Intro can be skipped. */
    }
    const timeout = setTimeout(() => setVisible(false), 1050)
    return () => clearTimeout(timeout)
  }, [visible])
  if (!visible) return null
  return (
    <button className="power-on" onClick={() => setVisible(false)} aria-label="跳过通电序幕">
      <svg viewBox="0 0 240 94" aria-hidden="true">
        <rect x="10" y="12" width="220" height="80" rx="10" />
        <path d="M14 16h51q5 0 9 4l38 28q5 4 0 8L74 84q-4 4-9 4H14m212-72h-51q-5 0-9 4l-38 28q-5 4 0 8l38 28q4 4 9 4h51" />
        <path d="M9 2v82H3M52 11V6h76v5" />
      </svg>
      <b>BLACKWELL</b>
      <span>点击跳过</span>
    </button>
  )
}

function Telemetry() {
  return (
    <div className="hero-stats">
      {stats.map((s) => (
        <a href={'#' + s.href} className="hero-stat" key={s.label}>
          <span className="stat-icon">
            <Icon name={s.icon} size={23} />
          </span>
          <div>
            <span className="stat-label">{s.label}</span>
            <strong>
              {s.value}
              <small>{s.unit}</small>
            </strong>
          </div>
        </a>
      ))}
    </div>
  )
}
function Cross({ pos }: { pos: string }) {
  return <i className={'reg-cross ' + pos} aria-hidden="true" />
}

function Hero() {
  return (
    <section id="overview" className="hero-scroll" aria-labelledby="hero-title">
      <div className="hero-sticky">
        <div className="hero-fog" aria-hidden="true" />
        <div className="hero-grid" aria-hidden="true" />
        <div className="site-width hero-inner">
          <div className="hero-scene-row">
            <div className="hero-copy">
              <div className="tech-kicker">
                <i className="signal-bars" aria-hidden="true">
                  <b />
                  <b />
                  <b />
                </i>{' '}
                NVIDIA BLACKWELL
              </div>
              <h1 id="hero-title" aria-label="GeForce RTX 5070">
                <span>GeForce</span>
                <strong>RTX 5070</strong>
              </h1>
              <div className="edition">
                <i />
                Founders Edition
              </div>
              <p className="hero-description">
                深入 Blackwell 架构，逐层拆解精密硬件。
                <br />
                在实时 3D 影棚中，探索图形与 AI 的核心。
              </p>
              <div className="hero-actions">
                <a className="hero-primary" href="#explode">
                  <Icon name="layers" size={18} />
                  探索内部构造
                </a>
                <a className="hero-secondary" href="#studio">
                  <Icon name="orbit" size={19} />
                  360° 影棚
                </a>
              </div>
            </div>
            <div className="hero-figure">
              <div className="figure-ghost" aria-hidden="true">
                BLACKWELL
              </div>
              <div className="figure-drafting" aria-hidden="true" />
              <div className="figure-top">
                <span className="live-label">
                  <i />
                  <span className="live-view-name">实时影棚</span>
                  <span className="frame-view-name">逐帧影棚</span>
                </span>
                <span className="view-label">PRODUCT VIEW</span>
              </div>
              <div className="hero-product">
                <Stage mode="hero" />
              </div>
              <Cross pos="reg-tr" />
              <Cross pos="reg-bl" />
              <div className="figure-caption">
                <i /> <span>GB205</span>
                <b>/</b> FOUNDERS EDITION
              </div>
              <svg className="axis" viewBox="0 0 47 41" aria-label="模型空间坐标">
                <g fill="none" strokeWidth="1">
                  <path d="M22 25V5" stroke="#a3ef46" />
                  <path d="m22 25 19 6m-19-6L8 35" stroke="#788174" />
                </g>
                <g fill="#9da799" fontSize="6" fontFamily="monospace">
                  <text x="22" y="5">
                    Y
                  </text>
                  <text x="42" y="33">
                    X
                  </text>
                  <text x="4" y="39">
                    Z
                  </text>
                </g>
                <circle cx="22" cy="25" r="2.2" fill="#a3ef46" />
              </svg>
            </div>
            <div className="scroll-copy" aria-hidden="true">
              {[
                '6,144 个 CUDA 核心，',
                '12 GB 高速显存，',
                '988 AI TOPS。',
                '一切，',
                '凝聚于 ',
                '242 毫米。',
              ].map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
          </div>
          <div className="hero-lower">
            <div className="stats-heading">
              <span>
                <i />
                核心参数 <b>/</b> <small>KEY SPECIFICATIONS</small>
              </span>
              <a href="#specs">
                完整规格 <Icon name="external" size={13} />
              </a>
            </div>
            <Telemetry />
            <div className="hero-foot">
              <a href="#explode">
                <span className="mouse-scroll" />
                <span>滚动探索</span>
                <i />
                <small>SCROLL TO EXPLORE</small>
              </a>
              <span className="chapter-index">
                <b>01</b> / 09 <i />
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Exploded() {
  const step = useShowcase((s) => {
    let index = 0
    for (let i = 1; i < layers.length; i++) if (s.explodeProgress >= layers[i].start) index = i
    return index
  })
  const layer = layers[step]
  return (
    <section id="explode" className="explode-scroll" aria-labelledby="explode-title">
      <div className="explode-sticky">
        <div className="explode-grid" aria-hidden="true" />
        <div className="site-width explode-inner">
          <div className="explode-heading">
            <div className="tech-kicker">
              <i className="signal-bars">
                <b />
                <b />
                <b />
              </i>{' '}
              EXPLODED VIEW
            </div>
            <h2 id="explode-title">
              逐层拆解<span>。</span>
            </h2>
          </div>
          <div className="explode-figure">
            <Stage mode="explode" />
          </div>
          <div className="layer-copy" key={step}>
            <span className="layer-eyebrow">
              0{step + 1} / 05 <i /> {layer.en}
            </span>
            <h3>{layer.name}</h3>
            <strong className="layer-value" aria-label={layer.value + ' ' + layer.unit}>
              {step === 2 ? (
                <span className="bandwidth-counter" aria-hidden="true">
                  {layer.value.split('').map((digit, place) => (
                    <span key={place} className="digit-window">
                      <span className="digit-reel" style={{ animationDuration: 430 + place * 90 + 'ms' }}>
                        {Array.from({ length: Number(digit) + 1 }, (_, n) => (
                          <i key={n}>{n}</i>
                        ))}
                      </span>
                    </span>
                  ))}
                </span>
              ) : (
                layer.value
              )}
              <small>{layer.unit}</small>
            </strong>
            <p>{layer.text}</p>
          </div>
          <div className="layer-controls" aria-label="选择拆解阶段">
            {layers.map((l, i) => (
              <button
                type="button"
                key={l.name}
                data-active={step === i}
                aria-pressed={step === i}
                onClick={() => jumpTo('explode', i === 4 ? 0.996 : (l.start + layers[i + 1].start) / 2)}
              >
                <span>0{i + 1}</span> {['外框', '散热', '显存', '裸晶', '重组'][i]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
export default function Opening() {
  return (
    <>
      <Preloader />
      <Hero />
      <Exploded />
    </>
  )
}
