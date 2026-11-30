import { useEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import Stage from '../scene/Stage'
import { useShowcase } from '../state'
import DetailDialog from '../components/DetailDialog'
import ChipMicroscope, { chipRegions } from './ChipMicroscope'
import { Benchmark, Comparison, FrameStream, ReflexPad } from './LabInstruments'
import './labs.css'

const blocks = [
  {
    title: '新一代流式多处理器',
    metric: '6,144',
    unit: 'CUDA Cores',
    summary: '可编程着色与神经网络着色器共享并行计算资源，为材质、光照和几何细节提供算力。',
    details:
      'GB205 的 6,144 个 CUDA 核心承担通用并行计算与图形着色。Blackwell SM 可将神经网络计算整合进可编程着色流程。',
    facts: [
      ['架构', 'NVIDIA Blackwell'],
      ['核心', 'GB205'],
      ['光栅单元', '80 ROPs'],
    ],
  },
  {
    title: '第 5 代 Tensor Cores',
    metric: '988',
    unit: 'AI TOPS · INT8',
    summary: '192 个 Tensor 核心原生支持 FP4，驱动低精度推理和 DLSS 4 多帧生成。',
    details:
      '第 5 代 Tensor Cores 支持 FP4 低精度矩阵运算。更小的权重表示有助于降低本地推理的显存占用。988 AI TOPS 对应此展示规格中的 INT8 指标。',
    facts: [
      ['Tensor 核心', '192'],
      ['原生精度支持', 'FP4'],
      ['推理算力', '988 AI TOPS · INT8'],
    ],
  },
  {
    title: '第 4 代 RT Cores',
    metric: '4',
    unit: '代 RT Cores',
    summary: 'Mega Geometry 加速复杂几何体的光线追踪，让动态场景保留更多细节。',
    details:
      '第四代 RT Cores 专门处理相交测试。Mega Geometry 面向高密度几何场景，可配合光线重建还原反射、阴影与间接光照。',
    facts: [
      ['硬件', '第 4 代 RT Cores'],
      ['几何加速', 'Mega Geometry'],
      ['光照重建', 'DLSS 4'],
    ],
  },
  {
    title: '第 9 代 NVENC',
    metric: '9',
    unit: '代 NVENC',
    summary: '硬件编码器在独立单元中处理视频，给实时预览与创作应用留出图形资源。',
    details: '第九代 NVENC 为支持的创作和直播应用提供硬件视频编码。AV1 编码可在既定带宽下保留更多画面细节。',
    facts: [
      ['编码器', '第 9 代 NVENC'],
      ['编码格式', 'AV1'],
      ['创作平台', 'NVIDIA Studio'],
    ],
  },
]

function SectionHeading({ kicker, title, body }: { kicker: string; title: string; body: string }) {
  return (
    <header className="lab-heading">
      <div className="lab-eyebrow">
        <i />
        {kicker}
      </div>
      <h2>{title}</h2>
      <p>{body}</p>
    </header>
  )
}

function RollingMetric({ value, reduced }: { value: string; reduced: boolean }) {
  const previous = useRef(Number(value.replace(/,/g, ''))),
    output = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const from = previous.current,
      to = Number(value.replace(/,/g, '')),
      start = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const fraction = reduced ? 1 : Math.min(1, (now - start) / 530),
        current = Math.round(from + (to - from) * (1 - (1 - fraction) ** 3))
      if (output.current) output.current.textContent = current.toLocaleString('en-US')
      previous.current = current
      if (fraction < 1) frame = requestAnimationFrame(draw)
    }
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [value, reduced])
  return (
    <span ref={output} aria-label={value}>
      {value}
    </span>
  )
}

function Architecture({ reduced }: { reduced: boolean }) {
  const [selection, setSelection] = useState({ index: 0, pulse: 0, origin: chipRegions[0].point }),
    [detail, setDetail] = useState(false)
  const stage = useRef<HTMLDivElement>(null),
    near = useInView(stage, { margin: '320px 0px', once: true })
  const block = blocks[selection.index]
  function select(index: number, origin = chipRegions[index].point) {
    setSelection((old) => ({ index, pulse: old.pulse + 1, origin }))
  }
  return (
    <section id="architecture" className="lab-section lab-grey">
      <div className="lab-wrap">
        <SectionHeading
          kicker="BLACKWELL ARCHITECTURE"
          title="Blackwell 架构显微镜"
          body="选择一个计算模块，在 GB205 裸晶上追踪它的电路。"
        />
        <div className="lab-architecture">
          <div ref={stage} className="lab-stage-shell">
            {near && (
              <ChipMicroscope
                selected={selection.index}
                pulse={selection.pulse}
                point={selection.origin}
                reduced={reduced}
                select={select}
              />
            )}
          </div>
          <div className="lab-chip-controls">
            <div className="lab-chip-options" aria-label="选择芯片计算模块">
              {chipRegions.map((region, i) => (
                <button
                  type="button"
                  key={region.name}
                  aria-pressed={i === selection.index}
                  onClick={() => select(i)}
                >
                  {region.name}
                </button>
              ))}
            </div>
            <div className="lab-chip-copy">
              <div className="lab-chip-metric">
                <RollingMetric value={block.metric} reduced={reduced} />
                <small>{block.unit}</small>
              </div>
              <h3>{block.title}</h3>
              <p>{block.summary}</p>
            </div>
            <button className="lab-detail-trigger" onClick={() => setDetail(true)}>
              <span>模块详情</span>
              <b aria-hidden="true">+</b>
            </button>
          </div>
        </div>
        {detail && (
          <DetailDialog title={block.title} eyebrow="BLACKWELL / GB205" onClose={() => setDetail(false)}>
            <p>{block.details}</p>
            <dl className="lab-facts">
              {block.facts.map(([key, val]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
            </dl>
            <a
              className="lab-source"
              href="https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/#specs"
              target="_blank"
              rel="noreferrer"
            >
              NVIDIA 架构与产品规格 ↗
            </a>
          </DetailDialog>
        )}
      </div>
    </section>
  )
}

function Cooling() {
  const thermal = useShowcase((s) => s.thermal),
    load = useShowcase((s) => s.load),
    setThermal = useShowcase((s) => s.setThermal),
    setLoad = useShowcase((s) => s.setLoad)
  const temp = Math.round(38 + ((load - 20) / 80) * 45),
    watts = Math.round(load * 2.5)
  return (
    <section id="thermal" className="lab-section lab-cooling">
      <div className="lab-wrap">
        <SectionHeading
          kicker="DUAL-FAN COOLING"
          title="双风扇散热风道"
          body="靠近接口的风扇将热风送往挡板，尾端风扇让气流穿过鳍片。调节 GPU 负载可观察两条排风路径。"
        />
        <div className="lab-thermal-bench">
          <div className="lab-stage-caption">
            <span>
              <i />
              {thermal ? '红外热成像' : '真实金属视角'}
            </span>
            <span>风道仿真</span>
          </div>
          <div className="lab-thermal-model">
            <Stage mode="thermal" />
          </div>
          <div className="lab-therm-legend">
            <span>
              <i />
              进风
            </span>
            <span>
              <i />
              排风
            </span>
          </div>
        </div>
        <div className="lab-console">
          <div className="lab-choice" aria-label="散热视角">
            {['真实金属视角', '红外热成像视角'].map((name, i) => (
              <button key={name} aria-pressed={thermal === !!i} onClick={() => setThermal(!!i)}>
                {name}
              </button>
            ))}
          </div>
          <label className="lab-load">
            <span>
              GPU 负载 <b>{load}%</b>
            </span>
            <input
              type="range"
              min="20"
              max="100"
              step="1"
              value={load}
              aria-label="GPU 负载"
              onChange={(event) => setLoad(Number(event.target.value))}
              style={{ background: `linear-gradient(90deg,#a3ff12 ${(load - 20) / 0.8}%,#363a32 0%)` }}
            />
          </label>
          <div className="lab-thermal-reading">
            <span>
              模拟核心温度<strong>{temp} °C</strong>
            </span>
            <span>
              模拟功耗<strong>{watts} W</strong>
            </span>
          </div>
        </div>
        <p className="lab-footnote">满载热设计功耗 250 W · 最高 GPU 温度 85 °C。</p>
      </div>
    </section>
  )
}

export default function Labs() {
  const reduced = useShowcase((s) => s.reducedMotion)
  return (
    <>
      <Architecture reduced={reduced} />
      <Cooling />
      <section id="dlss" className="lab-section lab-grey">
        <div className="lab-wrap">
          <SectionHeading
            kicker="DLSS 4"
            title="多帧生成与光追实验室"
            body="从一处反射，到两帧之间的运动，逐项比较神经渲染的画面与节拍。"
          />
          <Comparison />
          <div className="lab-instruments">
            <FrameStream reduced={reduced} />
            <Benchmark reduced={reduced} />
          </div>
        </div>
      </section>
      <section id="reflex" className="lab-section">
        <div className="lab-wrap">
          <SectionHeading
            kicker="NVIDIA REFLEX 2"
            title="Frame Warp 延迟体验舱"
            body="在两种渲染管线间切换，用指尖追踪同一个目标。"
          />
          <ReflexPad reduced={reduced} />
        </div>
      </section>
    </>
  )
}
