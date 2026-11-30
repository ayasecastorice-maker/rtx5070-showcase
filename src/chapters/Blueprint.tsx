import { useState } from 'react'

function DimensionDrawing({
  triple,
  itx,
  limit,
  scale,
}: {
  triple: boolean
  itx: boolean
  limit: number
  scale: number | null
}) {
  const viewWidth = Math.max(381, itx ? limit + 43 : 0)
  return (
    <div
      className={`col-blueprint-scroll${scale === null ? '' : ' col-physical'}`}
      tabIndex={scale === null ? undefined : 0}
      aria-label="显卡尺寸蓝图"
    >
      <svg
        className="col-drawing"
        viewBox={`0 0 ${viewWidth} 174`}
        style={scale === null ? undefined : { width: `${viewWidth * scale}mm` }}
        role="img"
        aria-label={`Founders Edition 长 242 毫米，宽 112 毫米${triple ? '，叠加 330 毫米三风扇参考轮廓' : ''}${itx ? `，机箱限长 ${limit} 毫米` : ''}`}
      >
        <defs>
          <pattern id="col-fin-hatch" width="1.9" height="3" patternUnits="userSpaceOnUse">
            <rect width="1.9" height="3" fill="#10181d" />
            <path d="M.4 0v3" stroke="#596c77" strokeWidth=".45" />
          </pattern>
          <pattern id="col-edge-contacts" width="1.75" height="4" patternUnits="userSpaceOnUse">
            <path d="M.6 0v4" stroke="#b8ac79" strokeWidth=".85" />
          </pattern>
        </defs>
        <g transform="translate(23 0)" fill="none" stroke="#a3b5bd" strokeWidth=".75">
          {triple && (
            <g stroke="#9d9daf" strokeWidth="1" strokeDasharray="2.4 2.4">
              <rect x="0" y="31" width="330" height="112" rx="8" />
              {[55, 165, 275].map((x) => (
                <circle key={x} cx={x} cy="87" r="45" />
              ))}
              <text x="330" y="151" textAnchor="end" fill="#b7b5c7" stroke="none" fontSize="4.7">
                330 mm
              </text>
            </g>
          )}
          <path d="M10 31v107H0v-1l8-1V31Z" fill="#526069" />
          <path d="M55 52V40h81v6h3v-4h11l2 3h-6v7Z" fill="#1c2528" />
          <path d="M56 41h10v4H56z M68 41h66v4H68z" fill="url(#col-edge-contacts)" stroke="none" />
          <rect x="10" y="50" width="232" height="93" rx="11" fill="#34414a" />
          <path
            d="M22 54H72Q77 54 80 57L119 93Q123 96.5 119 100L80 136Q77 139 72 139H22Q14 139 14 130V63Q14 54 22 54Z
               M230 54H180Q175 54 172 57L133 93Q129 96.5 133 100L172 136Q175 139 180 139H230Q238 139 238 130V63Q238 54 230 54Z"
            fill="url(#col-fin-hatch)"
          />
          <path d="M77 51L122 92Q126 96 130 92L175 51 M77 142L122 101Q126 97 130 101L175 142" stroke="#c4d3d6" strokeWidth=".5" />
          <text transform="translate(100 135) rotate(-43)" fill="#afbbc0" stroke="none" fontSize="3.4">RTX 5070</text>
          <g stroke="#a3df73" strokeWidth=".55">
            <path d="M0 29 V17 M242 29 V17 M0 20 H102 M140 20 H242 M-2 22 L2 18 M240 22 L244 18" />
            <text x="121" y="22" stroke="none" textAnchor="middle" fill="#bcf18e" fontSize="6">
              242 mm
            </text>
            <path d="M-3 31 H-13 M-3 143 H-13 M-10 31 V69 M-10 107 V143 M-12 33 L-8 29 M-12 145 L-8 141" />
            <text
              transform="translate(-8 88) rotate(-90)"
              stroke="none"
              textAnchor="middle"
              fill="#bcf18e"
              fontSize="5.6"
            >
              112 mm
            </text>
          </g>
          {itx && (
            <g stroke={limit < 242 ? '#ff786a' : '#a3ff12'} strokeWidth="1">
              <path d={`M${limit} 14 V149 H0`} strokeDasharray="3 2" />
              <text
                x={limit}
                y="10"
                textAnchor="end"
                fill="currentColor"
                style={{ color: limit < 242 ? '#ff786a' : '#a3ff12' }}
                stroke="none"
                fontSize="4.5"
              >
                ITX {limit} mm
              </text>
            </g>
          )}
          <g stroke="#73858b" strokeWidth=".7">
            <path d="M0 156v3h50v-3 M10 157v2 M20 157v2 M30 157v2 M40 157v2" />
            <text x="55" y="160.5" stroke="none" fill="#aab8bd" fontSize="4.3">
              50 mm
            </text>
          </g>
        </g>
      </svg>
    </div>
  )
}

const ports = [
  {
    label: 'DP 1',
    type: 'DisplayPort 2.1b',
    info: '三个 DisplayPort 接口之一。支持 DSC 的显示设备可达到 4K @ 480Hz 或 8K @ 120Hz。',
  },
  {
    label: 'DP 2',
    type: 'DisplayPort 2.1b',
    info: '第二个 DisplayPort 输出，可与其他输出组合连接多台显示器。',
  },
  {
    label: 'DP 3',
    type: 'DisplayPort 2.1b',
    info: '第三个 DisplayPort 输出。显卡最多支持同时连接四台显示器。',
  },
  { label: 'HDMI', type: 'HDMI 2.1b', info: '一个 HDMI 输出，可连接兼容的电视、投影机或显示器。' },
  {
    label: 'PCIe',
    type: 'PCI Express 5.0',
    info: '位于 PCB 边缘的金手指，将显卡连接到主板的 PCI Express 插槽。',
  },
] as const

function Ports() {
  const [selected, select] = useState(0)
  const item = ports[selected]
  return (
    <div className="col-ports-panel">
      <div className="col-panel-head">
        <h3>接口透视</h3>
        <span>I/O</span>
      </div>
      <div className="col-bracket" role="group" aria-label="选择显卡显示输出接口">
        <div className="col-vent" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="col-port-row">
          {ports.slice(0, 4).map((port, i) => (
            <button
              key={port.label}
              className="col-port"
              aria-pressed={selected === i}
              onClick={() => select(i)}
              onPointerEnter={() => select(i)}
              onFocus={() => select(i)}
            >
              <svg viewBox="0 0 42 21" aria-hidden="true">
                {i === 3 ? (
                  <>
                    <path d="M3 9l6-6h24l6 6v9H3z" />
                    <path d="M9 12h24" />
                  </>
                ) : (
                  <>
                    <path d="M3 3h30l6 6v9H3z" />
                    <path d="M9 12h24" />
                  </>
                )}
              </svg>
              <span>{port.label}</span>
            </button>
          ))}
        </div>
      </div>
      <button
        className="col-pcie"
        aria-pressed={selected === 4}
        onClick={() => select(4)}
        onPointerEnter={() => select(4)}
        onFocus={() => select(4)}
      >
        <i aria-hidden="true" />
        PCIe 5.0
      </button>
      <div className="col-port-readout" aria-live="polite">
        <strong>{item.type}</strong>
        <p>{item.info}</p>
      </div>
    </div>
  )
}

export default function Blueprint() {
  const [triple, setTriple] = useState(false)
  const [itx, setItx] = useState(false)
  const [physical, setPhysical] = useState(false)
  const [calibration, setCalibration] = useState(1)
  const [limit, setLimit] = useState(260)
  return (
    <div className="col-engineering">
      <div className="col-blue-panel">
        <div className="col-panel-head">
          <h3>装机比例尺</h3>
          <span>242 × 112 mm</span>
        </div>
        <DimensionDrawing triple={triple} itx={itx} limit={limit} scale={physical ? calibration : null} />
        <div className="col-blue-controls" aria-label="蓝图叠加图层">
          <button aria-pressed={triple} onClick={() => setTriple(!triple)}>
            330 mm 三风扇卡
          </button>
          <button aria-pressed={itx} onClick={() => setItx(!itx)}>
            ITX 机箱限长
          </button>
          <button aria-pressed={physical} onClick={() => setPhysical(!physical)}>
            1:1 实物尺寸
          </button>
        </div>
        {itx && (
          <label className="col-range">
            <span>
              机箱限长 <b>{limit} mm</b>
            </span>
            <input
              type="range"
              min="160"
              max="380"
              step="1"
              value={limit}
              onChange={(event) => setLimit(+event.target.value)}
            />
            <small>{limit < 242 ? `超出限长 ${242 - limit} mm` : `长度余量 ${limit - 242} mm`}</small>
          </label>
        )}
        {physical && (
          <label className="col-range">
            <span>
              屏幕校准 <b>{Math.round(calibration * 100)}%</b>
            </span>
            <input
              type="range"
              min=".5"
              max="2"
              step=".01"
              value={calibration}
              onChange={(event) => setCalibration(+event.target.value)}
            />
            <small>用尺子对齐图中的 50 mm 标尺。窄屏可横向滑动蓝图。</small>
          </label>
        )}
      </div>
      <Ports />
    </div>
  )
}
