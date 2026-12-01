import { useEffect, useRef } from 'react'
import { useShowcase } from '../state'
import type { SceneMode, StudioPreset } from './shaders'
import { machinedEdge } from './machinedEdge'
import { viewAngles } from './viewAngles'
import { softwareRotor } from './softwareRotor'
import { edgeContacts, contactPitch, contactWidth, contactRoot, contactEnd, edgeBanks, bevelStart, insertionEdge, tabOutline } from './pcieEdge'

// Resolution-independent software renderer for WebGL context loss and first paint.
// The same local coordinate system is used for the card, orbit, section cuts and labels.
const corners = [
  [-252, -102],
  [252, -102],
  [252, 102],
  [-252, 102],
]
const tau = Math.PI * 2
const leftBay = new Path2D(
  'M-243,68 Q-243,92 -220,92 H-119 Q-108,92 -100,84 L-17,9 Q-8,1 -16,-8 L-99,-83 Q-107,-92 -119,-92 H-220 Q-243,-92 -243,-68 Z',
)
const bays = new Path2D(leftBay)
bays.addPath(leftBay, new DOMMatrix([-1, 0, 0, 1, 0, 0]))
const waist = 'C107,98.5 101.3,96.1 94.3,89.7 L11.6,14.3 Q0,3.7 -11.6,14.3 L-94.3,89.7 C-101.3,96.1 -107,98.5 -116.4,98.5'
const topInsert = new Path2D('M116.4,98.5 ' + waist + ' Z')
const machinedFace = new Path2D('M116.4,98.5 ' + waist +
  ' H-221.4 Q-248.5,98.5 -248.5,71.7 V-71.7 Q-248.5,-98.5 -221.4,-98.5 H-116.4' +
  ' C-107,-98.5 -101.3,-96.1 -94.3,-89.7 L-11.6,-14.3 Q0,-3.7 11.6,-14.3 L94.3,-89.7 C101.3,-96.1 107,-98.5 116.4,-98.5' +
  ' H221.4 Q248.5,-98.5 248.5,-71.7 V71.7 Q248.5,98.5 221.4,98.5 Z')
machinedFace.addPath(bays)
const insertPockets = new Path2D(topInsert)
insertPockets.addPath(topInsert, new DOMMatrix([1, 0, 0, -1, 0, 0]))
// The fan face has two round wells set within the same cast-metal loops as the fin face.
const rearCarrier = new Path2D(bays)
for (const x of [-139, 139]) {
  rearCarrier.moveTo(x + 94.5, 0)
  rearCarrier.arc(x, 0, 94.5, 0, tau)
}
const retentionPlate = new Path2D(
  'M-102,-36 H91 L96,-32 H135 L140,-27 H153 V-11 H142 L134,-2 V2 L142,11 H153 V27 H140 L136,32 H96 L92,36 H-102 Z',
)
const mountFlange = new Path2D(
  'M-34,3.7 H36.7 V20.2 Q36.7,21.6 35.2,21.6 H21.8 V14.8 A4.9,4.9 0 0 0 12,14.8 V21.6 H-32.6 Q-34,21.6 -34,20.2 Z',
)
mountFlange.moveTo(-12, 14.5)
mountFlange.ellipse(-16.2, 14.5, 4.2, 5.3, 0, 0, tau)
const displayPort = new Path2D('M-16.4,-6.2 H16.4 Q17.1,-6.2 17.1,-5.5 V0.8 L11.5,6.2 H-16.4 Q-17.1,6.2 -17.1,5.5 V-5.5 Q-17.1,-6.2 -16.4,-6.2 Z')
const hdmiPort = new Path2D('M-14,-5.4 H14 Q14.6,-5.4 14.6,-4.8 V1.8 L12.6,2.5 L10.5,5.5 H-10.5 L-12.6,2.5 L-14.6,1.8 V-4.8 Q-14.6,-5.4 -14,-5.4 Z')
const powerWells = new Path2D()
for (const [row, keys] of [[1,1,1,1,-1,1], [1,1,1,0,-1,1]].entries()) {
  for (const [column, key] of keys.entries()) {
    const x = (column - 2.5) * 5.8, y = row * 5.8 - 1.5
    powerWells.moveTo(x - 2.6, y + 2.6)
    powerWells.lineTo(x + 2.6, y + 2.6)
    powerWells.lineTo(x + 2.6, y - 2.6 + (key > 0 ? 1 : 0))
    if (key > 0) powerWells.lineTo(x + 1.6, y - 2.6)
    powerWells.lineTo(x - 2.6 + (key < 0 ? 1 : 0), y - 2.6)
    if (key < 0) powerWells.lineTo(x - 2.6, y - 1.6)
    powerWells.closePath()
  }
}
powerWells.roundRect(-9.6, -8.7, 19.2, 3.4, .3)
const ioPlate = new Path2D(
  'M-256,-92 H-277 Q-280,-92 -280,-89 L-278,-86 H-259 V151 L-257,157 H-253 L-252,146 V-85 Q-252,-92 -256,-92 Z',
)
const connector = new Path2D()
for (const [i, [x, y]] of tabOutline(insertionEdge).entries()) {
  if (i === 0) connector.moveTo(x * 98, y * 98)
  else connector.lineTo(x * 98, y * 98)
}
connector.closePath()
const connectorPads = new Path2D()
for (const bank of edgeContacts)
  for (let i = 0; i < bank.count; i++)
    connectorPads.rect((bank.first + i * contactPitch - contactWidth / 2) * 98,
      contactRoot * 98, contactWidth * 98, (contactEnd - contactRoot) * 98)
const finTips = new Path2D()
const finFlanks = new Path2D()
for (let x = -244; x < 245; x += 3.08) {
  finFlanks.rect(x, -98, 1.6, 196)
  finTips.rect(x, -98, 0.66, 196)
}
// A rounded rectangle swept through the quarter-round shoulders of the casting.
// Each contour station has its own outward normal, including along the straight runs.
const wallContour: { x: number; y: number; nx: number; ny: number }[] = []
for (const [corner, [cx, cy]] of [
  [228, 78],
  [-228, 78],
  [-228, -78],
  [228, -78],
].entries()) {
  for (let j = 0; j <= 12; j++) {
    const angle = ((corner + j / 12) * Math.PI) / 2
    const nx = Math.cos(angle), ny = Math.sin(angle)
    wallContour.push({ x: cx + nx * 24, y: cy + ny * 24, nx, ny })
  }
}
const shoulder = [-90, -72, -54, -36, -18, 0, 0, 18, 36, 54, 72, 90].map((degree, index) => {
  const angle = degree * Math.PI / 180
  const radial = Math.cos(angle), axial = Math.sin(angle)
  return { radial, axial, inset: 3.5 * (1 - radial), z: (index < 6 ? -37.5 : 37.5) + axial * 3.5 }
})
const wallRings = shoulder.map(({radial, axial, inset, z}) =>
  wallContour.map(({x, y, nx, ny}) => ({
    x: x - nx * inset, y: y - ny * inset, z, nx: nx * radial, ny: ny * radial, nz: axial,
  })),
)
const insertRows = [5, 20, 43, 66, 81, 85, 89, 92, 95, 98.5]
function insertHeight(y: number) {
  const t = Math.max(0, Math.min(1, (y - 7) / 90))
  const shoulder = Math.max(0, Math.min(1, (y - 81) / 16))
  return -2.2 + .72 * Math.sin(Math.PI * t) - 3.0 * shoulder ** 2
}

let satinTile: HTMLCanvasElement | undefined
function makeSatinTile() {
  const tile = document.createElement('canvas')
  tile.width = 640
  tile.height = 192
  const tileContext = tile.getContext('2d')
  if (!tileContext) return undefined
  const sample = tileContext.createImageData(tile.width, tile.height)
  let seed = 413
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let y = 0; y < tile.height; y++) {
    // Long, interrupted machining marks along the stock. Different lengths avoid
    // the repeating horizontal bars of a hatch texture when viewed close up.
    const line = (random() - 0.5) * 9
    let streak = 0,
      filtered = 0
    for (let x = 0; x < tile.width; x++) {
      if (random() < 0.045) streak = (random() - 0.5) * 22
      filtered += (streak - filtered) * 0.2
      const seam = Math.min(1, x / 12, (tile.width - 1 - x) / 12)
      const grain = line + filtered * seam + (random() - 0.5) * 4
      const i = (y * tile.width + x) * 4
      sample.data[i] = sample.data[i + 1] = sample.data[i + 2] = grain < 0 ? 0 : 255
      sample.data[i + 3] = Math.abs(grain) * (grain < 0 ? 2 : 1)
    }
  }
  tileContext.putImageData(sample, 0, 0)
  return tile
}
function satinGrain(c: CanvasRenderingContext2D) {
  satinTile ??= makeSatinTile()
  if (!satinTile) return null
  const pattern = c.createPattern(satinTile, 'repeat')
  pattern?.setTransform(new DOMMatrix().scale(0.57, 0.45))
  return pattern
}
function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}
function grad(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  x2: number,
  y2: number,
  stops: [number, string][],
) {
  const g = c.createLinearGradient(x, y, x2, y2)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  return g
}

export default function DevicePoster({ mode, preset }: { mode: SceneMode; preset: StudioPreset }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const camera = useRef({ orbitX: 0, orbitY: 0, zoom: 1 })
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ctx = el.getContext('2d', { alpha: true })
    if (!ctx) return
    const screen = ctx
    let c = screen
    const grain = satinGrain(c)
    let rotor: ReturnType<typeof softwareRotor> | undefined
    let thermalShell: { below: HTMLCanvasElement; above: HTMLCanvasElement } | undefined
    let frontBevel: ReturnType<typeof machinedEdge> | undefined
    let rearBevel: ReturnType<typeof machinedEdge> | undefined
    let w = 0,
      h = 0,
      px = 1
    let { orbitX, orbitY, zoom } = camera.current
    const pointers = new Map<number, { x: number; y: number }>()
    let scheduled = 0,
      visible = true,
      scrollWas = -1,
      thermalWas = false,
      loadWas = 0
    let previousTime = 0,
      scanAmount = 0,
      fanPhase = 0,
      flowPhase = 0
    let cx = 1,
      sx = 0,
      cy = 1,
      sy = 0,
      cz = 1,
      sz = 0
    const project = (x: number, y: number, z: number) => {
      const rx = cy * x + sy * z,
        rz = -sy * x + cy * z
      const ry = cx * y - sx * rz,
        depth = sx * y + cx * rz
      return [cz * rx - sz * ry, sz * rx + cz * ry, depth]
    }
    function draw() {
      scheduled = 0
      if (!w || !h || !visible) return
      const st = useShowcase.getState(),
        p = mode === 'hero' ? st.heroProgress : mode === 'explode' ? st.explodeProgress : 0
      scrollWas = p
      thermalWas = st.thermal
      loadWas = st.load
      const t = st.reducedMotion ? 0 : p
      const spread = mode === 'explode' ? Math.min(1, p / 0.4, (1 - p) / 0.18) : 0
      const ir = mode === 'thermal' && st.thermal
      const time = performance.now()
      const dt = previousTime ? Math.min(0.1, (time - previousTime) / 1000) : 0
      const goal = ir ? 1 : 0
      if (st.reducedMotion || !previousTime) scanAmount = goal
      else scanAmount += Math.max(-dt / 0.85, Math.min(dt / 0.85, goal - scanAmount))
      previousTime = time
      if (!st.reducedMotion) {
        fanPhase += dt * (0.8 + st.load * 0.047)
        flowPhase += dt * (0.095 + (0.38 * st.load) / 100)
      }
      const wire = preset === 'blueprint',
        xr = preset === 'xray'
      const [pitch, yaw, zAngle] = viewAngles(mode, t, spread)
      const xAngle = pitch + orbitY,
        yAngle = yaw + orbitX
      cx = Math.cos(xAngle)
      sx = Math.sin(xAngle)
      cy = Math.cos(yAngle)
      sy = Math.sin(yAngle)
      cz = Math.cos(zAngle)
      sz = Math.sin(zAngle)
      const boardZ = 22 - spread * 68
      const dieZ = boardZ + 13 + spread * 29
      const finZ = 36 + spread * 67,
        fanZ = -36 - spread * 98,
        backZ = -41 - spread * 178,
        frameZ = 41 + spread * 181
      const frameTravel = frameZ - 41, backTravel = backZ + 41
      // Fit the mounting tab as well as the separated planes at every orbit angle.
      let spanX = 1,
        spanY = 1
      for (const [left, right, bottom, top, z] of [
        [-252, 252, -102, 102, frameZ],
        [-247, 247, -97, 97, finZ],
        [-252, 252, -102, 102, backZ],
        [-233, 233, -94, 94, fanZ],
        [-224, 131, -88, 128, boardZ],
        [-280, -252, -102, 157, backTravel - 36],
        [-280, -252, -102, 157, backTravel + 36],
      ]) {
        for (const x of [left, right])
          for (const y of [bottom, top]) {
            const [u, v] = project(x, y, z)
            spanX = Math.max(spanX, Math.abs(u))
            spanY = Math.max(spanY, Math.abs(v))
          }
      }
      const scale = Math.min((w * 0.46) / spanX, (h * 0.46) / spanY, w / 540, h / 285) * zoom
      c.setTransform(px, 0, 0, px, 0, 0)
      c.clearRect(0, 0, w, h)
      const pos = (x: number, y: number, z: number) => {
        const r = project(x, y, z)
        return [w / 2 + r[0] * scale, h / 2 - r[1] * scale]
      }
      const plane = (z: number) => {
        const p0 = pos(0, 0, z),
          p1 = pos(1, 0, z),
          p2 = pos(0, 1, z)
        c.setTransform(
          px * (p1[0] - p0[0]),
          px * (p1[1] - p0[1]),
          px * (p2[0] - p0[0]),
          px * (p2[1] - p0[1]),
          px * p0[0],
          px * p0[1],
        )
      }
      const titanium = preset === 'titanium'
      const center = project(0, 0, 1)[2]
      const reflectionX = -45 + 240 * sy + 36 * sx
      // A finite softbox shifts across flat brushed metal as the camera orbits.
      // Parallel grooves stretch the highlight. Its tighter lobe falls on the milled edges below.
      function panelReflection(width: number, sign = 1) {
        const x = reflectionX + 22 * sign
        return grad(c, x - width, 80 * sign, x + width, -8 * sign, [
          [0, 'rgba(222,231,240,0)'],
          [0.32, 'rgba(216,220,226,.024)'],
          [0.53, titanium ? 'rgba(239,241,244,.23)' : 'rgba(224,227,234,.17)'],
          [0.7, 'rgba(228,232,236,.055)'],
          [1, 'rgba(220,227,234,0)'],
        ])
      }
      function board() {
        plane(boardZ)
        rounded(c, -224, -88, 355, 178, 7)
        c.fillStyle = '#172e25'
        c.fill()
        c.strokeStyle = '#747052'
        c.lineWidth = 0.65
        for (let i = 0; i < 52; i++) {
          const x = -222 + 7 * i
          c.beginPath()
          c.moveTo(x, -90)
          c.lineTo(x + 8, -68)
          c.lineTo(x + 8, -39)
          c.lineTo(x + 19, -26)
          c.stroke()
        }
        c.fillStyle = '#252823'
        c.fill(connector)
        c.save()
        c.clip(connector)
        c.fillStyle = grad(c, 0, contactRoot * 98, 0, contactEnd * 98, [
          [0, '#70675b'],
          [0.42, '#ac9f87'],
          [0.84, '#e2d5b9'],
          [1, '#897c66'],
        ])
        c.fill(connectorPads)
        c.fillStyle = '#605a46'
        c.fillRect(-159, bevelStart * 98, 178, (insertionEdge - bevelStart) * 98)
        c.restore()
        for (let i = 0; i < 6; i++) {
          const a = (i * tau) / 6,
            x = Math.cos(a) * 72,
            y = Math.sin(a) * 57
          rounded(c, x - 13, y - 10, 27, 20, 1.7)
          c.fillStyle = '#141b17'
          c.fill()
          c.strokeStyle = xr || spread > 0.6 ? '#a3ff12' : '#52624b'
          c.stroke()
        }
      }
      function die() {
        plane(dieZ)
        c.fillStyle = '#889983'
        c.fillRect(-34, -29, 68, 58)
        c.fillStyle = grad(c, -22, -20, 23, 20, [
          [0, '#bd9977'],
          [0.4, '#778782'],
          [0.7, '#ccd7be'],
          [1, '#758b8b'],
        ])
        c.fillRect(-23, -20, 46, 40)
        c.strokeStyle = '#717e62'
        for (let i = 0; i < 17; i++) {
          c.beginPath()
          c.moveTo(-21 + i * 2.6, -18)
          c.lineTo(-21 + i * 2.6, 18)
          c.stroke()
        }
      }
      function contactEdge() {
        // The edge-on PCB still has thickness. At the PCIe edge this strip sits ahead of the shroud.
        const p0 = pos(0, 128, boardZ), p1 = pos(1, 128, boardZ), p2 = pos(0, 128, boardZ + 1)
        c.setTransform(px * (p1[0] - p0[0]), px * (p1[1] - p0[1]),
          px * (p2[0] - p0[0]), px * (p2[1] - p0[1]), px * p0[0], px * p0[1])
        c.fillStyle = wire ? '#a1b6c2' : '#36352c'
        for (const [a, b] of edgeBanks) c.fillRect(a * 98, -1.0, (b-a) * 98, 2)
      }
      function wallShade(nx: number, ny: number, nz = 0) {
        const [vx, vy, toward] = project(nx, ny, nz)
        const rx = 2 * vx * toward, ry = 2 * vy * toward
        const key = Math.exp(-((rx + .54) ** 2) / .12 - (ry - .30) ** 2 / .85)
        const rim = Math.exp(-((rx - .76) ** 2) / .047 - (ry + .14) ** 2 / .68)
        return Math.round((titanium ? 43 : 23) + 16 * Math.max(0, vy) + 45 * key + 52 * rim)
      }
      function wallColor(value: number) {
        return wire ? `rgb(${value + 12},${value + 28},${value + 35})` : `rgb(${value},${value + 1},${value + 3})`
      }
      function shellWall() {
        c.setTransform(px, 0, 0, px, 0, 0)
        const rings = wallRings.map(ring => ring.map(v => ({
          p: pos(v.x, v.y, frameTravel + v.z),
          depth: project(v.nx, v.ny, v.nz)[2],
          tone: wallShade(v.nx, v.ny, v.nz),
        })))
        c.lineWidth = .42 / px
        for (let band = 1; band < rings.length; band++) {
          const near = rings[band], far = rings[band - 1]
          for (let i = 0; i < near.length; i++) {
            const j = (i + 1) % near.length
            const a = near[i], b = near[j], d = far[i], e = far[j]
            if (a.depth + b.depth + d.depth + e.depth < 0) continue
            // Interpolate around the bend on vertical walls and across its
            // shoulder on the top/bottom rolls, whichever has the steeper light gradient.
            const around = Math.abs(b.tone + e.tone - a.tone - d.tone) >
              Math.abs(a.tone + b.tone - d.tone - e.tone)
            const start2 = around ? a : e, end1 = around ? e : a
            const start = (d.tone + start2.tone) / 2, end = (end1.tone + b.tone) / 2
            c.fillStyle = Math.abs(start - end) < 2 ? wallColor(Math.round(start)) : grad(c,
              (d.p[0] + start2.p[0]) / 2, (d.p[1] + start2.p[1]) / 2,
              (end1.p[0] + b.p[0]) / 2, (end1.p[1] + b.p[1]) / 2,
              [[0, wallColor(Math.round(start))], [1, wallColor(Math.round(end))]])
            c.beginPath()
            c.moveTo(a.p[0], a.p[1])
            c.lineTo(b.p[0], b.p[1])
            c.lineTo(e.p[0], e.p[1])
            c.lineTo(d.p[0], d.p[1])
            c.closePath()
            c.strokeStyle = c.fillStyle
            c.fill()
            c.stroke()
          }
        }
      }
      function side(i: number) {
        const next = (i + 1) % 4,
          [x, y] = corners[i],
          [X, Y] = corners[next]
        const axis = i % 2 === 0 ? 252 : 102
        const half = axis - 24
        const isBracket = i === 3
        const edgeX = isBracket ? -256 : (x + X) / 2, edgeY = (y + Y) / 2
        const travel = isBracket ? backTravel : frameTravel
        const p0 = pos(edgeX, edgeY, travel),
          p1 = pos(edgeX + (X - x) / (2 * axis), edgeY + (Y - y) / (2 * axis), travel),
          p2 = pos(edgeX, edgeY, travel + 1)
        c.setTransform(
          px * (p1[0] - p0[0]),
          px * (p1[1] - p0[1]),
          px * (p2[0] - p0[0]),
          px * (p2[1] - p0[1]),
          px * p0[0],
          px * p0[1],
        )
        if (isBracket) {
          // In end view the +Y retention fingers point right and the fans are above the ports.
          c.scale(-1, -1)
          c.fillStyle = wire ? '#344952' : '#25262a'
          c.fill(retentionPlate)
          c.save()
          const fold = pos(-256, -104, travel)
          const foldU = pos(-256, -104, travel - 1), foldV = pos(-257, -104, travel)
          c.setTransform(px*(foldU[0]-fold[0]), px*(foldU[1]-fold[1]),
            px*(foldV[0]-fold[0]), px*(foldV[1]-fold[1]), px*fold[0], px*fold[1])
          c.fillStyle = wallColor(wallShade(0,-1) + 7)
          c.fill(mountFlange, 'evenodd')
          c.restore()
          if (project(-1, 0, 0)[2] <= 0) return
          rounded(c, -94.4, -31.6, 188.7, 64.1, 7.8)
          c.fillStyle = grad(c, -30, -38, 30, 38, [[0,'#5b5b5d'], [.55,'#313234'], [1,'#141517']])
          c.fill()
          rounded(c, -92, -29.2, 183.9, 59.3, 5.4)
          c.fillStyle = grad(c, -82, -35, 82, 48, [
            [0, '#27282a'], [0.4, '#3e4043'], [0.73, '#252629'], [1, '#494a4c'],
          ])
          c.fill()
          for (let k = 0; k < 4; k++) {
            const u = -64.6 + k * 44.1, hdmi = k === 3
            const ventX = -58.7 + k * 39.7
            rounded(c, ventX - 18, .6, 36, 28.4, 1.3)
            c.fillStyle = '#0a0b0c'
            c.fill()
            c.strokeStyle = wire ? '#7491a2' : '#48484a'
            c.lineWidth = 0.7
            c.stroke()
            c.fillStyle = '#303236'
            for (let rib = -5; rib <= 5; rib++) c.fillRect(ventX + rib * 3.2 - .35, .8, .7, 28)
            c.save()
            c.translate(u,-12.2)
            const port = hdmi ? hdmiPort : displayPort
            c.fillStyle = '#08090a'
            c.fill(port)
            c.strokeStyle = wire ? '#c4d8e2' : '#676768'
            c.lineWidth = .8
            c.stroke(port)
            c.fillStyle = '#444446'
            const width = hdmi ? 19.2 : 23, tip = hdmi ? -.2 : 1
            c.fillRect(-width/2, tip-.65, width, 1.3)
            c.fillStyle = '#776f59'
            for (let pin = 0; pin < 10; pin++) c.fillRect((pin - 4.5) * (width-2.8)/10, tip+.4, .45, .38)
            c.restore()
          }
          for (const u of [-84.3,84.9]) for (const z of [-24,24.8]) {
            c.beginPath()
            c.arc(u, z, 4.4, 0, tau)
            c.fillStyle = '#353638'
            c.fill()
            c.strokeStyle = '#595b5e'
            c.lineWidth = .5
            c.stroke()
            c.beginPath()
            for (let i = 0; i < 24; i++) {
              const angle = tau*i/24, r = 1.65 + .46*Math.cos(6*angle)
              const x = u + r*Math.cos(angle), y = z + r*Math.sin(angle)
              if (!i) c.moveTo(x,y)
              else c.lineTo(x,y)
            }
            c.closePath()
            c.fillStyle = '#101113'
            c.fill()
          }
          return
        }
        const shade = wallShade(edgeX / 252, edgeY / 102)
        c.fillStyle = grad(c, -half, 0, half, 0, [
          [0, wallColor(shade)], [0.19, wallColor(shade + 3)], [0.45, wallColor(shade + 9)],
          [0.83, wallColor(shade + 2)], [1, wallColor(shade)],
        ])
        c.fillRect(-half, -37.5, half * 2, 75)
        if (grain && !wire) {
          c.save()
          c.globalAlpha *= 0.3
          c.fillStyle = grain
          c.fillRect(-half, -37.5, half * 2, 75)
          c.restore()
        }
        if (i === 1) {
          for (const u of [-28, 32]) {
            c.beginPath()
            c.arc(u, -18, 4.3, 0, tau)
            c.fillStyle = '#17181a'
            c.fill()
            c.strokeStyle = wire ? '#9ab5c3' : '#525356'
            c.lineWidth = 0.65
            c.stroke()
            c.beginPath()
            c.arc(u, -18.2, 2.1, 0, tau)
            c.fillStyle = '#08090a'
            c.fill()
          }
          return
        }
        // The vent insert has a larger rolled shoulder than the adjoining
        // cast ends. Both split lines round inward over the last ~10 units.
        const normalY = Math.sign(edgeY), tangentX = Math.sign(X - x)
        const shoulderDepth = i === 0 ? 10.8 : 5
        const shoulderInset = i === 0 ? 5.2 : 3
        const endRadius = i === 0 ? 9.5 : 4.1
        const shoulderAngles = [-90,-74,-58,-42,-26,-12,0,0,12,26,42,58,74,90]
        const strips = shoulderAngles.map((degrees, index) => {
          const angle = degrees * Math.PI / 180, cs = Math.cos(angle), sn = Math.sin(angle)
          const z = (index < 7 ? -1 : 1) * (40-shoulderDepth) + shoulderDepth*sn
          const inset = shoulderInset * (1-cs)
          const edge = 104 - endRadius * (1-cs)
          const p = (u: number) => pos(edgeX + tangentX*u, edgeY - normalY*inset, travel + z)
          const normalLength = Math.hypot(cs*shoulderDepth, sn*shoulderInset)
          const tone = wallShade(0, normalY*cs*shoulderDepth/normalLength, sn*shoulderInset/normalLength)
          return {left: p(-edge), right: p(edge), center: p(0), color: wallColor(Math.round(.72*tone))}
        })
        c.save()
        c.setTransform(px, 0, 0, px, 0, 0)
        c.lineWidth = .48/px
        for (let j = 1; j < strips.length; j++) {
          const a = strips[j-1], b = strips[j]
          c.beginPath()
          c.moveTo(a.left[0], a.left[1])
          c.lineTo(a.right[0], a.right[1])
          c.lineTo(b.right[0], b.right[1])
          c.lineTo(b.left[0], b.left[1])
          c.closePath()
          c.fillStyle = c.strokeStyle = grad(c, a.center[0], a.center[1], b.center[0], b.center[1],
            [[0,a.color],[1,b.color]])
          c.fill()
          c.stroke()
        }
        c.restore()
        for (const z of [-5, 7]) {
          rounded(c, -89, z - 3.1, i === 0 ? 115 : 175, 6.2, 2)
          c.fillStyle = '#0a0a0c'
          c.fill()
        }
        if (i === 0) {
          rounded(c, 32.6, -28.2, 54.1, 43.2, 4)
          c.fillStyle = grad(c, 34,-15,87,1, [[0,'#202125'], [.33,'#08090a'], [1,'#303034']])
          c.fill()
          c.save()
          c.clip()
          // Render the socket on its actual tilted mating plane. Parallax
          // shifts the recessed pin tips against the keyed mouths on orbit.
          if (project(.6,-.8,0)[2] > .035) {
            const socketPoint = (u: number, v: number, depth: number) =>
              pos(49.1 - .8*v + .6*depth, -91.3 - .6*v - .8*depth, travel - 6.5 + u)
            const origin = socketPoint(0,0,0), u = socketPoint(1,0,0), v = socketPoint(0,1,0), d = socketPoint(0,0,1)
            const ux = u[0]-origin[0], uy = u[1]-origin[1], vx = v[0]-origin[0], vy = v[1]-origin[1]
            const dx = d[0]-origin[0], dy = d[1]-origin[1], area = ux*vy - uy*vx
            const shiftX = (dx*vy - dy*vx)/area, shiftY = (ux*dy - uy*dx)/area
            c.setTransform(px*ux,px*uy,px*vx,px*vy,px*origin[0],px*origin[1])
            c.fillStyle = '#1c1d20'
            c.fillRect(-4.15 - 3*shiftX, 8.35 - 3*shiftY, 8.3, 2.65)
            rounded(c, -18.4,-10,36.8,18.7,.9)
            c.fillStyle = wire ? '#54626b' : '#3a3b3e'
            c.fill()
            c.fillStyle = '#101113'
            c.fill(powerWells)
            c.clip(powerWells)
            c.fillStyle = '#a89f8a'
            for (let row = 0; row < 2; row++) for (let col = 0; col < 6; col++) {
              const x = (col-2.5)*5.8 - 1.6*shiftX, y = row*5.8 - 1.5 - 1.6*shiftY
              c.fillRect(x-.5,y-.5,1,1)
            }
            for (let pin = 0; pin < 4; pin++)
              c.fillRect((pin-1.5)*3.8 - 3.4*shiftX, -7 - 3.4*shiftY, .6, .6)
          }
          c.restore()
          c.save()
          c.scale(1, -1)
          c.textAlign = 'center'
          c.font = '700 13px Arial'
          c.fillStyle = wire ? '#bad0dc' : '#929395'
          c.fillText('GEFORCE RTX', 171, 4.4)
          c.restore()
        } else {
          rounded(c, -50, 18, 150, 7, 1)
          c.fillStyle = '#111214'
          c.fill()
        }
      }
      function sinks() {
        plane(finZ)
        rounded(c, -247, -97, 494, 194, 20)
        c.fillStyle = wire ? '#142027' : '#0b0c0d'
        c.fill()
        c.save()
        c.clip()
        c.fillStyle = wire ? '#30404b' : '#242527'
        c.fill(finFlanks)
        c.fillStyle = grad(c, reflectionX - 242, 96, reflectionX + 249, -75, [
          [0, wire ? '#b0c8d6' : '#36383c'],
          [0.17, wire ? '#8da6b8' : '#838689'],
          [0.28, wire ? '#5f798a' : '#4a4b4e'],
          [0.54, wire ? '#7794a8' : '#303135'],
          [0.79, wire ? '#9db7cb' : '#75777a'],
          [1, wire ? '#658393' : '#38393b'],
        ])
        c.fill(finTips)
        c.restore()
      }
      function fan(sign: number) {
        if (!spread && !xr && !wire && center > 0) return
        plane(fanZ)
        c.translate(sign * 139, 0)
        const ring = c.createRadialGradient(-12, 17, 4, 0, 0, 94)
        ring.addColorStop(0, '#101113')
        ring.addColorStop(0.93, '#0e0f11')
        ring.addColorStop(0.972, '#2f3034')
        ring.addColorStop(1, '#17181a')
        c.beginPath()
        c.arc(0, 0, 94, 0, tau)
        c.fillStyle = wire ? '#1b303a' : ring
        c.fill()
        if (!wire) {
          c.save()
          c.clip()
          if (sign < 0) c.rotate(Math.PI / 2)
          c.fillStyle = '#191a1c'
          c.fill(finTips)
          c.restore()
          c.strokeStyle = grad(c, -83 + sy * 30, -75, 82, 70, [
            [0, '#1d1f20'],
            [0.24, '#7a7c7d'],
            [0.36, '#2e3031'],
            [0.72, '#26282a'],
            [1, '#8b8b8c'],
          ])
          c.lineWidth = 1.2
          c.beginPath()
          c.arc(0, 0, 91.8, 0, tau)
          c.stroke()
        }
        const rotation = mode === 'thermal' ? fanPhase : 0
        c.setTransform(px, 0, 0, px, 0, 0)
        const hubCenter = pos(sign * 139, 0, fanZ)
        rotor ??= softwareRotor(mode === 'thermal')
        rotor(c, project, hubCenter[0], hubCenter[1], scale, rotation + sign * .08, wire)
        plane(fanZ - 3)
        c.translate(sign * 139, 0)
        c.beginPath()
        c.arc(0, 0, 91, 0, tau)
        c.lineWidth = 1.9
        c.strokeStyle = wire ? '#9eb5c4' : '#34363c'
        c.stroke()
        plane(fanZ - 5)
        c.translate(sign * 139, 0)
        const hub = c.createConicGradient(-1.15 + 0.87 * sy - 0.31 * sx, 0, 0)
        for (const [offset, tone] of [
          [0, '#18191c'], [0.14, '#505159'], [0.18, '#a2a3a7'], [0.23, '#404147'],
          [0.39, '#24252a'], [0.48, '#65666e'], [0.54, '#2b2c32'], [0.65, '#393a40'],
          [0.69, '#898a91'], [0.76, '#34353b'], [0.9, '#242528'], [1, '#18191c'],
        ] as const) hub.addColorStop(offset, tone)
        c.fillStyle = wire ? '#263841' : hub
        c.beginPath()
        c.arc(0, 0, 29.5, 0, tau)
        c.fill()
        for (const j of [28.5, 30.5]) {
          c.beginPath()
          c.arc(0, 0, j, 0, tau)
          c.strokeStyle = wire ? '#8396a1' : 'rgba(22,23,24,.58)'
          c.lineWidth = 0.85
          c.stroke()
        }
      }
      function shellFace(fanSide: boolean) {
        const facing = fanSide ? -1 : 1
        const z = fanSide ? backZ : frameZ
        plane(z - facing * 2.1)
        c.strokeStyle = wire ? '#6b8696' : '#252528'
        c.lineWidth = 4
        c.stroke(bays)
        plane(z)
        c.fillStyle = grad(c, reflectionX - 268, 105, reflectionX + 235, -70, [
          [0, wire ? '#9ab5c8' : fanSide ? '#333438' : '#77767b'],
          [0.17, titanium ? '#d5d6d6' : fanSide ? '#7c7c81' : '#c6c5c6'],
          [0.23, titanium ? '#afb1b3' : fanSide ? '#393a3e' : '#817f83'],
          [0.39, wire ? '#98b6c7' : fanSide ? '#242529' : '#58575b'],
          [0.56, titanium ? '#d1d2d3' : fanSide ? '#4e4f53' : '#a2a0a2'],
          [0.68, titanium ? '#8e9095' : fanSide ? '#27282b' : '#5d5d61'],
          [1, wire ? '#708fa4' : fanSide ? '#393a3d' : '#8b8a8c'],
        ])
        c.fill(machinedFace, 'evenodd')
        if (grain && !wire) {
          c.save()
          if (fanSide) c.globalAlpha *= 0.27
          c.fillStyle = grain
          c.fill(machinedFace, 'evenodd')
          c.restore()
        }
        if (!wire && center * facing > 0) {
          const bevel = fanSide
            ? (rearBevel ??= machinedEdge(machinedFace, insertPockets, -1))
            : (frontBevel ??= machinedEdge(machinedFace, insertPockets, 1))
          bevel(c, xAngle, yAngle, zAngle, titanium, project)
        } else if (wire) {
          c.strokeStyle = '#bfd4e0'
          c.lineWidth = 0.8
          c.stroke(machinedFace)
        }
        for (const sign of [-1, 1]) {
          // The wide part of each insert returns towards the side wall. Project
          // its changing height before drawing the same brushed finish into each strip.
          const slopeAt = (y: number) => (insertHeight(y + .25) - insertHeight(y - .25)) * 2
          const softbox = (y: number) => {
            const slope = slopeAt(y), length = Math.hypot(1, slope)
            const [nx, ny, nz] = project(0, -sign*slope/length, facing/length)
            return .025 + .18 * Math.exp(-((2*nx*nz+.5)**2)/.19 - (2*ny*nz-.27)**2/.63)
          }
          for (let row = 1; row < insertRows.length; row++) {
            const a = insertRows[row-1], b = insertRows[row]
            const slope = (insertHeight(b)-insertHeight(a))/(b-a)
            const offset = z + facing * (insertHeight(a)-slope*a)
            const origin = pos(0, 0, offset), u = pos(1, 0, offset), v = pos(0, sign, offset + facing*slope)
            c.save()
            c.setTransform(px*(u[0]-origin[0]), px*(u[1]-origin[1]), px*(v[0]-origin[0]), px*(v[1]-origin[1]),
              px*origin[0], px*origin[1])
            c.beginPath()
            c.rect(-117, a-.14, 234, b-a+.28)
            c.clip()
            c.fillStyle = grad(c, -104, 98, 86, 9, [
              [0, wire ? '#496678' : titanium ? '#939698' : fanSide ? '#303135' : sign > 0 ? '#68686b' : '#525256'],
              [0.57, wire ? '#2d4656' : titanium ? '#717477' : fanSide ? '#232426' : sign > 0 ? '#4d4e51' : '#38393b'],
              [1, wire ? '#223644' : titanium ? '#575b5d' : fanSide ? '#17181b' : sign > 0 ? '#47474a' : '#313134'],
            ])
            c.fill(topInsert)
            if (!wire) {
              c.save()
              if (fanSide) c.globalAlpha *= 0.32
              c.fillStyle = panelReflection(107, sign)
              c.fill(topInsert)
              c.restore()
              c.fillStyle = grad(c, 0, a, 0, b, [
                [0, `rgba(210,215,221,${softbox(a)})`], [1, `rgba(210,215,221,${softbox(b)})`],
              ])
              c.fill(topInsert)
            }
            if (grain && !wire) {
              c.save()
              if (fanSide) c.globalAlpha *= 0.2
              c.fillStyle = grain
              c.fill(topInsert)
              c.restore()
            }
            c.strokeStyle = wire ? '#b4cbd8' : '#2b2b2e'
            c.lineWidth = 0.7
            c.stroke(topInsert)
            c.restore()
          }
        }
        plane(z)
        c.save()
        c.translate(fanSide ? -66 : -49, fanSide ? 54 : -63)
        c.rotate((facing * 43 * Math.PI) / 180)
        c.scale(1, -facing)
        c.textAlign = 'center'
        c.fillStyle = wire ? '#c9dbe7' : '#27282b'
        c.font = fanSide ? '500 5.5px Arial' : '500 8.5px Arial'
        c.fillText('RTX 5070', 0.24, fanSide ? 1.9 : 3.3)
        c.fillStyle = wire ? '#c9dbe7' : fanSide ? '#444449' : '#9c9b9e'
        c.fillText('RTX 5070', 0, fanSide ? 1.7 : 3)
        c.restore()
      }
      function back() {
        plane(backZ + 1)
        c.fillStyle = grad(c, -250, 90, 230, -100, [
          [0, wire ? '#819fb0' : '#2c2d31'],
          [0.34, titanium ? '#65676b' : '#212225'],
          [0.66, wire ? '#496271' : '#38393c'],
          [1, titanium ? '#797b7e' : '#25262a'],
        ])
        c.fill(rearCarrier, 'evenodd')
        if (!wire) {
          c.save()
          c.globalAlpha *= 0.28
          c.fillStyle = panelReflection(181)
          c.fill(rearCarrier, 'evenodd')
          c.restore()
        }
        if (grain && !wire) {
          c.save()
          c.globalAlpha *= 0.22
          c.fillStyle = grain
          c.fill(rearCarrier, 'evenodd')
          c.restore()
        }
        shellFace(true)
      }
      function bracket() {
        plane(backTravel)
        c.fillStyle = grad(c, -260, -92, -250, 155, [
          [0, '#505155'],
          [0.12, '#2c2d30'],
          [0.76, '#4c4d50'],
          [1, '#646568'],
        ])
        c.fill(ioPlate)
        c.strokeStyle = '#484a4b'
        c.lineWidth = 0.8
        c.stroke(ioPlate)
      }
      const drawFans = () => { fan(-1); fan(1) }
      const surfaces = [
        { z: project(0, 0, boardZ)[2], draw: board },
        { z: project(0, 0, dieZ)[2], draw: die },
        { z: project(0, 0, finZ)[2], draw: sinks },
        { z: project(0, 0, frameTravel)[2], draw: shellWall },
        { z: project(0, 0, backZ)[2], draw: back },
        { z: project(-256, 0, backTravel)[2], draw: bracket },
        {
          z: project(0, 0, fanZ)[2],
          draw: drawFans,
        },
        { z: project(0, 0, frameZ)[2], draw: () => shellFace(false) },
      ]
      if (project(0, 1, 0)[2] > 0) surfaces.push({ z: project(-68, 128, boardZ)[2], draw: contactEdge })
      for (let i = 0; i < 4; i++) {
        const [x, y] = corners[i],
          [x2, y2] = corners[(i + 1) % 4]
        const edgeX = (x + x2) / 2, edgeY = (y + y2) / 2
        if (i === 3 || project(edgeX, edgeY, 0)[2] > 0) {
          const depth = project(edgeX, edgeY, i === 3 ? backTravel : frameTravel)[2]
          surfaces.push({ z: depth + 0.2, draw: () => side(i) })
        }
      }
      function paintSurface(surface: typeof surfaces[number]) {
        c.save()
        const internal = surface.draw === board || surface.draw === die || surface.draw === contactEdge
        if (xr && !internal) c.globalAlpha = 0.16
        if (mode === 'explode' && !internal && p >= 0.38 && p <= 0.92) {
          const reveal = Math.max(0, Math.min(1, (p - 0.38) / 0.1, (0.92 - p) / 0.1))
          c.globalAlpha *= 1 - reveal * 0.89
        }
        surface.draw()
        c.restore()
      }
      if (mode === 'thermal') {
        // The fixed rig and shroud can lie on either side of the rotating fan
        // plane. Preserve both depth layers, including the open intakes.
        if (!thermalShell) {
          const index = surfaces.sort((a, b) => a.z - b.z).findIndex(s => s.draw === drawFans)
          const renderLayer = (items: typeof surfaces) => {
            const layer = document.createElement('canvas')
            layer.width = screen.canvas.width
            layer.height = screen.canvas.height
            c = layer.getContext('2d')!
            items.forEach(paintSurface)
            c = screen
            return layer
          }
          thermalShell = { below: renderLayer(surfaces.slice(0, index)), above: renderLayer(surfaces.slice(index + 1)) }
        }
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.drawImage(thermalShell.below, 0, 0)
        paintSurface({ z: 0, draw: drawFans })
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.drawImage(thermalShell.above, 0, 0)
      } else {
        surfaces.sort((a, b) => a.z - b.z).forEach(paintSurface)
      }
      if (scanAmount > 0) {
        plane(center < 0 ? fanZ - 1 : frameZ + 1)
        c.save()
        rounded(c, -251, -101, 502, 202, 22)
        c.clip()
        c.globalCompositeOperation = 'source-atop'
        const r = 65 + st.load * 1.15
        const g = c.createRadialGradient(0, 0, 4, 0, 0, r)
        g.addColorStop(0, 'rgba(255,239,31,.91)')
        g.addColorStop(0.34, 'rgba(255,71,20,.80)')
        g.addColorStop(0.71, 'rgba(207,15,123,.73)')
        g.addColorStop(1, 'rgba(11,65,226,.56)')
        c.fillStyle = g
        c.fillRect(-252, -113, 504 * scanAmount, 226)
        if (scanAmount < 1) {
          c.fillStyle = '#a3ff12'
          c.fillRect(-252 + 504 * scanAmount - 1, -113, 2, 226)
        }
        c.restore()
      }
      if (mode === 'thermal') {
        c.setTransform(px, 0, 0, px, 0, 0)
        const now = st.reducedMotion ? 0.38 : flowPhase
        for (let i = 0; i < 150; i++) {
          const t = (i * 0.618034 + now) % 1,
            a = i * 2.39996 + t * 1.1,
            r = (0.2 + ((i * 37) % 97) / 100) * 74
          const atTail = i % 2 === 1
          let x = (atTail ? 139 : -139) + Math.cos(a) * r
          let y = Math.sin(a) * r
          let z = (t - 0.55) * 229
          if (!atTail && t > 0.48) {
            const bend = (t - 0.48) / 0.52
            x += (-318 - x) * bend
            y *= 1 - 0.3 * bend
            z = -16 + 8 * Math.sin(Math.PI * bend)
          }
          const q = pos(x, y, z)
          c.fillStyle = t < 0.49 ? 'rgba(0,229,255,.6)' : 'rgba(255,59,48,.6)'
          c.fillRect(q[0], q[1], 1.6, 1.6)
        }
      }
      if (mode === 'explode') {
        const [x, y, z, label]: [number, number, number, string] =
          p < 0.18
            ? [190, 96, frameZ, '242 × 112 mm']
            : p < 0.38
              ? [139, 0, fanZ, '250 W TGP']
              : p < 0.6
                ? [-72, 0, boardZ, '12 GB GDDR7']
                : p < 0.82
                  ? [0, 0, dieZ, '263 mm²']
                  : [-49, -63, frameZ, 'GB205']
        const q = pos(x, y, z)
        const dir = q[0] > w * 0.54 ? -1 : 1
        const endX = Math.max(47, Math.min(w - 47, q[0] + dir * (w < 490 ? 72 : 104)))
        const endY = Math.max(24, Math.min(h - 16, q[1] - 34))
        c.setTransform(px, 0, 0, px, 0, 0)
        c.strokeStyle = '#a8c57e'
        c.lineWidth = 1
        c.beginPath()
        c.arc(q[0], q[1], 3, 0, tau)
        c.fillStyle = '#a3ff12'
        c.fill()
        c.beginPath()
        c.moveTo(q[0], q[1])
        c.lineTo(q[0] + dir * 26, endY)
        c.lineTo(endX, endY)
        c.stroke()
        c.textAlign = dir > 0 ? 'right' : 'left'
        c.fillStyle = '#d2d9c9'
        c.font = '10.5px monospace'
        c.fillText(label, endX, endY - 6)
      }
      // Procedure is demand-driven, except the visible thermal airflow simulation.
      if (mode === 'thermal' && !st.reducedMotion) scheduled = requestAnimationFrame(draw)
    }
    function request() {
      if (!scheduled) scheduled = requestAnimationFrame(draw)
    }
    function measure() {
      w = el!.clientWidth
      h = el!.clientHeight
      thermalShell = undefined
      px = Math.min(devicePixelRatio || 1, 1.5)
      el!.width = Math.round(w * px)
      el!.height = Math.round(h * px)
      request()
    }
    const resize = new ResizeObserver(measure)
    resize.observe(el)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) request()
    })
    io.observe(el)
    const unsub = useShowcase.subscribe((st) => {
      if (
        (mode === 'hero' && st.heroProgress !== scrollWas) ||
        (mode === 'explode' && st.explodeProgress !== scrollWas) ||
        (mode === 'thermal' && (st.thermal !== thermalWas || st.load !== loadWas))
      )
        request()
    })
    const updateZoom = (factor: number) => {
      zoom = Math.max(0.6, Math.min(2.5, zoom * factor))
    }
    const down = (e: PointerEvent) => {
      if (mode !== 'studio') return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      el.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      const previous = pointers.get(e.pointerId)
      if (!previous) return
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1]
      if (other) {
        const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y)
        if (oldDistance > 1) updateZoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / oldDistance)
      } else {
        orbitX += (e.clientX - previous.x) * 0.009
        orbitY += (e.clientY - previous.y) * 0.009
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      request()
    }
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
    }
    const wheel = (e: WheelEvent) => {
      if (mode === 'studio') {
        e.preventDefault()
        updateZoom(Math.exp(-e.deltaY * 0.0011))
        request()
      }
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    measure()
    return () => {
      camera.current = { orbitX, orbitY, zoom }
      cancelAnimationFrame(scheduled)
      unsub()
      resize.disconnect()
      io.disconnect()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [mode, preset])
  return (
    <canvas
      ref={canvas}
      aria-label="GeForce RTX 5070 Founders Edition 工业模型"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        touchAction: mode === 'studio' ? 'none' : undefined,
      }}
    />
  )
}
