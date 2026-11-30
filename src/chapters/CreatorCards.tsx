import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import DetailDialog from '../components/DetailDialog'
import CreatorArtwork, { DenoiseTexture } from './CreatorArtwork'

const tools = [
  {
    name: '本地大模型',
    engine: 'LOCAL LLM',
    description: '让私有知识库在本机回答。',
    detail:
      '在 LM Studio 中运行与 12 GB 显存相适配的量化模型，也可以在 AnythingLLM 中连接本地推理服务。把个人文档加入检索库后，相关段落会与问题一起送入模型。选择本地嵌入和推理服务时，文件可以留在自己的设备上。',
    spec: '第 5 代 Tensor Cores · 原生 FP4',
  },
  {
    name: '生成式影像',
    engine: 'COMFYUI',
    description: '从随机噪点逐步还原画面。',
    detail:
      '在 ComfyUI 中串联文本编码、扩散采样与图像解码节点。支持的模型与算子可利用 FP4 降低权重的显存占用。可用的分辨率和批次大小由模型、量化方式与工作流决定。',
    spec: '12 GB GDDR7 · 192-bit',
  },
  {
    name: '创意工作流',
    engine: 'NVIDIA STUDIO',
    description: '用专用引擎处理视频导出。',
    detail:
      '第 9 代 NVENC 为支持硬件编码的应用提供专用视频引擎。使用 Premiere Pro 或 DaVinci Resolve 时，可在导出选项中选择受支持的硬件编码格式。Blender 等 3D 工具则可调用 GPU 渲染。',
    spec: '第 9 代 NVENC · AV1',
  },
  {
    name: '本地 AI 助手',
    engine: 'PROJECT G-ASSIST',
    description: '用自然语言了解系统状态。',
    detail:
      'Project G-Assist 在本地运行，可通过对话查询支持的系统指标，并协助调整兼容的硬件与游戏设置。卡片中的对话演示怎样查询显卡功耗规格。',
    spec: 'NVIDIA Blackwell · 本地推理',
  },
  {
    name: '人声降噪',
    engine: 'NVIDIA BROADCAST',
    description: '让清晰人声穿过环境噪声。',
    detail:
      'Broadcast 使用 GPU 加速处理麦克风与摄像头输入。语音降噪可抑制背景干扰，摄像头效果包括背景虚化与眼神接触。卡片将含噪合成波形平滑为原始信号。',
    spec: 'Tensor Cores · AI 音视频处理',
  },
  {
    name: '修复画面细节',
    engine: 'RTX VIDEO / REMIX',
    description: '探索视频超分与经典游戏的光追重制。',
    detail:
      'RTX Video Super Resolution 可为受支持的浏览器视频增强细节。RTX Remix 则面向兼容的经典游戏，支持更新材质、灯光和渲染效果。画面对比以程序化街景演示细节变化。',
    spec: 'RTX Video · RTX Remix',
  },
] as const

function Terminal({ active }: { active: boolean }) {
  const answer = '已从本地资料提取摘要。\nBlackwell 原生支持 FP4。'
  const [chars, setChars] = useState(0)
  useEffect(() => {
    if (!active) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setChars(answer.length)
      return
    }
    setChars(0)
    const start = performance.now()
    const timer = window.setInterval(() => {
      const n = Math.min(answer.length, Math.floor((performance.now() - start) / 35))
      setChars(n)
      if (n === answer.length) clearInterval(timer)
    }, 36)
    return () => clearInterval(timer)
  }, [active, answer.length])
  return (
    <div className="col-terminal" aria-hidden="true">
      <div className="col-term-top">
        <span>
          <i /> LOCAL INFERENCE
        </span>
        <b>FP4</b>
      </div>
      <div className="col-term-line">
        <em>›</em> 读取本地知识库
      </div>
      <div className="col-term-out">
        {active ? answer.slice(0, chars) : '模型就绪。'}
        <i />
      </div>
    </div>
  )
}

function CardVisual({ index, active }: { index: number; active: boolean }) {
  switch (index) {
    case 0:
      return <Terminal active={active} />
    case 1:
      return (
        <div className="col-art-image">
          <CreatorArtwork type="landscape" />
          <DenoiseTexture />
        </div>
      )
    case 2:
      return (
        <div className="col-encode" aria-hidden="true">
          <div className="col-encode-head">
            <span>
              <b /> EXPORT
            </span>
            <i>AV1</i>
          </div>
          <div>
            <small>VIDEO</small>
            <i className="col-track">
              <b />
            </i>
          </div>
          <div>
            <small>NVENC</small>
            <i className="col-track">
              <b />
            </i>
          </div>
          <div className="col-encode-tail">
            TIMELINE <i /> <i /> <i /> <i />
          </div>
        </div>
      )
    case 3:
      return (
        <div className="col-chat" aria-hidden="true">
          <span>显卡功耗规格？</span>
          <b>
            <i />
            250 W TGP
          </b>
        </div>
      )
    case 4:
      return (
        <div className="col-wave">
          <CreatorArtwork type="wave" active={active} />
        </div>
      )
    default:
      return (
        <div className="col-remix">
          <CreatorArtwork type="city" />
          <div className="col-remix-soft">
            <CreatorArtwork type="city" />
          </div>
          <b>RTX VIDEO</b>
        </div>
      )
  }
}

function CreatorCard({ index, onOpen }: { index: number; onOpen: () => void }) {
  const item = tools[index]
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (index !== 5 || !card.current) return
    const el = card.current
    const observer = new IntersectionObserver(([entry]) => {
      el.classList.toggle('col-remix-visible', entry.isIntersecting)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [index])
  const track = (event: PointerEvent<HTMLElement>) => {
    const el = card.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
    el.style.setProperty('--my', `${event.clientY - rect.top}px`)
  }
  return (
    <article
      ref={card}
      className={`col-card col-card-${index} ${hover || focus ? 'col-active' : ''}`}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onPointerMove={track}
      onFocusCapture={() => setFocus(true)}
      onBlurCapture={() => setFocus(false)}
    >
      <div className="col-card-art">
        <CardVisual index={index} active={hover || focus} />
      </div>
      <div className="col-card-foot">
        <div className="col-card-label">{item.engine}</div>
        <h3>{item.name}</h3>
        <p>{item.description}</p>
      </div>
      <button className="col-plus" aria-label={`查看${item.name}详情`} onClick={onOpen}>
        +
      </button>
    </article>
  )
}

export default function CreatorCards() {
  const [selected, select] = useState<number | null>(null)
  const item = selected === null ? null : tools[selected]
  return (
    <section id="creators" className="col-creators col-section">
      <div className="col-inner">
        <header className="col-heading">
          <p className="col-eyebrow">CREATOR ECOSYSTEM</p>
          <h2>
            创作者的 AI 工具箱<span>.</span>
          </h2>
        </header>
        <div className="col-bento">
          {tools.map((tool, i) => (
            <CreatorCard key={tool.engine} index={i} onOpen={() => select(i)} />
          ))}
        </div>
      </div>
      {item && (
        <DetailDialog title={item.name} eyebrow={item.engine} onClose={() => select(null)}>
          <p>{item.detail}</p>
          <p className="col-dialog-spec">{item.spec}</p>
        </DetailDialog>
      )}
    </section>
  )
}
