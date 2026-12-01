import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import Stage from '../scene/Stage'
import Blueprint from './Blueprint'
import CreatorCards from './CreatorCards'
import './collection.css'

const specGroups = [
  {
    name: '架构与核心',
    entries: [
      ['架构与 GPU', 'NVIDIA Blackwell · GB205'],
      ['制程与裸晶', 'TSMC 4N FinFET · 263 mm²'],
      ['CUDA 核心', '6,144 CUDA Cores'],
      ['Tensor 核心', '192 个第 5 代 Tensor Cores · 原生 FP4 · 988 AI TOPS（INT8）'],
      ['光线追踪核心', '第 4 代 RT Cores · Mega Geometry'],
      ['光栅操作单元', '80 ROPs'],
      ['基础频率', '2.16–2.33 GHz'],
      ['加速频率', '2.51 GHz（2510–2512 MHz）'],
    ],
  },
  {
    name: '显存与总线',
    entries: [
      ['显存容量与类型', '12 GB GDDR7'],
      ['显存位宽', '192-bit'],
      ['等效数据速率', '28 Gbps'],
      ['显存带宽', '672–675 GB/s · 较 GeForce RTX 4070 提升约 33%'],
      ['主机总线', 'PCI Express 5.0'],
    ],
  },
  {
    name: '显示与编码',
    entries: [
      ['显示输出', '3× DisplayPort 2.1b + 1× HDMI 2.1b'],
      ['最高输出规格', '4K @ 480Hz 或 8K @ 120Hz（DSC）'],
      ['同时连接显示器', '最多 4 屏'],
      ['硬件编码', '第 9 代 NVIDIA NVENC'],
    ],
  },
  {
    name: '功耗与物理尺寸',
    entries: [
      ['总显卡功耗', '250 W TGP'],
      ['官方建议系统电源', '650 W'],
      ['最高 GPU 温度', '85 °C'],
      ['Founders Edition 尺寸', '242 × 112 × 40 mm · 紧凑双槽'],
      ['首发建议零售价', '$549 起 · Founders Edition $549.99'],
    ],
  },
  {
    name: 'AI 与驱动生态',
    entries: [
      ['DLSS 4', '多帧生成（Multi Frame Generation）、光线重建、超分辨率、DLAA'],
      ['低延迟技术', 'NVIDIA Reflex 2 · Frame Warp'],
      ['图形 API', 'DirectX 12 Ultimate · Vulkan 1.4'],
    ],
  },
] as const

const allSpecsText = [
  'NVIDIA GeForce RTX 5070 Founders Edition',
  ...specGroups.map((group) =>
    [group.name, ...group.entries.map(([key, value]) => key + '　' + value)].join('\n'),
  ),
].join('\n\n')

async function copySpecs() {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(allSpecsText)
      return true
    } catch {
      /* The selection fallback also works in an insecure local preview. */
    }
  }
  const previous = document.activeElement
  const el = document.createElement('textarea')
  el.style.cssText = 'position:fixed;left:-9999px;top:0'
  el.value = allSpecsText
  document.body.appendChild(el)
  try {
    el.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    el.remove()
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  }
}

function SpecTable() {
  const [category, setCategory] = useState('全部')
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState<'idle' | 'done' | 'manual'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const normalize = (value: string) =>
    value
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s,，×-]/g, '')
  const search = normalize(query.trim())
  const visible = specGroups
    .filter((group) => category === '全部' || category === group.name)
    .map((group) => ({
      ...group,
      entries: group.entries.filter(([key, value]) => normalize(group.name + key + value).includes(search)),
    }))
    .filter((group) => group.entries.length > 0)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const copy = async () => {
    if (timer.current) clearTimeout(timer.current)
    if (await copySpecs()) {
      setCopied('done')
      timer.current = setTimeout(() => setCopied('idle'), 2500)
    } else setCopied('manual')
  }
  return (
    <div className="col-spec-data">
      <div className="col-spec-toolbar">
        <h3>完整技术规格</h3>
        <div className="col-spec-actions">
          <label className="col-search">
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.3" />
              <path d="m12.7 12.7 4 4" />
            </svg>
            <input
              aria-label="搜索技术规格"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索参数"
            />
          </label>
          <button onClick={() => void copy()} className="col-copy">
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <rect x="7" y="6" width="10" height="11" rx="2" />
              <path d="M12.5 3H5a2 2 0 0 0-2 2v7" />
            </svg>
            <span aria-live="polite">{copied === 'done' ? '已复制完整规格' : '复制完整规格'}</span>
          </button>
        </div>
      </div>
      {copied === 'manual' && (
        <label className="col-manual">
          选中并复制完整规格
          <textarea readOnly value={allSpecsText} onFocus={(event) => event.target.select()} />
        </label>
      )}
      <div className="col-filter" aria-label="筛选规格类别">
        {['全部', ...specGroups.map((group) => group.name)].map((name) => (
          <button key={name} aria-pressed={name === category} onClick={() => setCategory(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="col-tables">
        {visible.map((group) => (
          <table key={group.name}>
            <caption>{group.name}</caption>
            <tbody>
              {group.entries.map(([key, value]) => (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
        {visible.length === 0 && (
          <div className="col-empty" role="status">
            <p>没有找到匹配的规格。</p>
            <button
              onClick={() => {
                setQuery('')
                setCategory('全部')
              }}
            >
              显示全部规格
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const presets = [
  ['obsidian', 'Obsidian Studio'],
  ['titanium', 'Titanium Daylight'],
  ['xray', 'X-Ray Cutaway'],
  ['blueprint', 'Blueprint CAD'],
] as const
type Preset = (typeof presets)[number][0]

const referencePhotos = [
  [14, '双风扇面'], [24, '供电侧'], [27, '接口挡板'],
  [28, '鳍片面'], [26, '金手指侧'], [25, '尾盖'],
] as const

function Studio() {
  const [preset, setPreset] = useState<Preset>('obsidian')
  const [referencesOpen, setReferencesOpen] = useState(false)
  const magnetic = (event: MouseEvent<HTMLAnchorElement>) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left - bounds.width / 2) * 0.09
    const y = (event.clientY - bounds.top - bounds.height / 2) * 0.16
    event.currentTarget.style.setProperty('--tx', x + 'px')
    event.currentTarget.style.setProperty('--ty', y + 'px')
  }
  return (
    <section id="studio" className={`col-studio col-section col-studio-${preset}`}>
      <div className="col-inner">
        <header className="col-heading">
          <p className="col-eyebrow">360° PRODUCT STUDIO</p>
          <h2>
            自由影棚<span>.</span>
          </h2>
        </header>
        <div className="col-stage-frame">
          <div className="col-stage-label">
            RTX 5070 <b>/</b> FOUNDERS EDITION
          </div>
          <div className="col-stage-holder" data-lenis-prevent>
            <Stage mode="studio" preset={preset} />
          </div>
          <p className="col-orbit-tip">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <ellipse cx="12" cy="13" rx="10" ry="4.5" transform="rotate(-20 12 13)" />
              <path d="m18 5 1 3-3 1" />
            </svg>
            拖动旋转 · 滚轮或双指缩放
          </p>
        </div>
        <div className="col-studio-presets" aria-label="影棚渲染预设">
          {presets.map(([key, name]) => (
            <button key={key} aria-pressed={preset === key} onClick={() => setPreset(key)}>
              <i className={'col-swatch col-swatch-' + key} />
              {name}
            </button>
          ))}
        </div>
        <details className="col-photo-reference" onToggle={event => setReferencesOpen(event.currentTarget.open)}>
          <summary>实物照片与模型六面图</summary>
          {referencesOpen && <>
            <nav aria-label="LanOC 评测样卡实拍">
              <span>LanOC 实拍</span>
              {referencePhotos.map(([id, face]) => (
                <a key={id} href={'https://lanoc.org/images/reviews/2025/nvidia_rtx_5070_fe/image_' + id + '.jpg'}
                  target="_blank" rel="noopener noreferrer">{face} ↗</a>
              ))}
            </nav>
            <a href={import.meta.env.BASE_URL + 'reference/rtx5070-fe-views.png?v=fe-casting-2'} target="_blank" rel="noopener noreferrer">
              <img src={import.meta.env.BASE_URL + 'reference/rtx5070-fe-views.png?v=fe-casting-2'}
                width="1440" height="1070" alt="本站模型的六面正投影，点击查看原尺寸" />
            </a>
          </>}
        </details>
        <div className="col-buy">
          <div>
            <p>GeForce RTX 5070 Founders Edition</p>
            <div>
              <strong>$549</strong>
              <span>起</span>
            </div>
            <small>首发建议零售价 · Founders Edition $549.99 · 建议系统电源 650 W</small>
          </div>
          <a
            href="https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/"
            target="_blank"
            rel="noopener noreferrer"
            onMouseMove={magnetic}
            onMouseLeave={(event) => {
              event.currentTarget.style.removeProperty('--tx')
              event.currentTarget.style.removeProperty('--ty')
            }}
          >
            访问 NVIDIA 官网 <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  )
}

export default function Collection() {
  return (
    <div className="col-collection">
      <CreatorCards />
      <section id="specs" className="col-specs col-section">
        <div className="col-inner">
          <header className="col-heading">
            <p className="col-eyebrow">ENGINEERING SPECIFICATIONS</p>
            <h2>
              尺寸与技术规格<span>.</span>
            </h2>
          </header>
          <Blueprint />
          <SpecTable />
        </div>
      </section>
      <Studio />
    </div>
  )
}
