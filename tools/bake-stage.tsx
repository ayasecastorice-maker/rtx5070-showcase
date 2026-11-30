import { createRoot } from 'react-dom/client'
import { _roots } from '@react-three/fiber'
import { Box3, OrthographicCamera, Vector3 } from 'three'
import WebGLStage from '../src/scene/WebGLStage'
import { useShowcase } from '../src/state'

// This entry is mounted only by the offline baker. Use the actual showcase lighting,
// moving parts, camera fit, and callout projection so Lite follows the real-time scene.
const width = 900
const height = 560
const mode = new URL(location.href).searchParams.get('mode') === 'explode' ? 'explode' : 'hero'
const makeSvg = <K extends keyof SVGElementTagNameMap>(name: K) =>
  document.createElementNS('http://www.w3.org/2000/svg', name)
const leaders = { current: { line: makeSvg('path'), dot: makeSvg('circle'), text: makeSvg('text') } }
const output = document.createElement('canvas')
output.width = width
output.height = height
const ctx = output.getContext('2d', { willReadFrequently: true })!
ctx.imageSmoothingEnabled = true
ctx.imageSmoothingQuality = 'high'
useShowcase.setState({ reducedMotion: true })

// Viewing the intake by turning the card across its long axis keeps the
// bracket on the left and places the PCIe fingers below it, as in photo 14.
const inspectionAngles = {
  front: [0, 0, 0],
  rear: [Math.PI, 0, 0],
  power: [-Math.PI / 2, 0, 0],
  pcie: [Math.PI / 2, 0, 0],
  io: [0, Math.PI / 2, -Math.PI / 2],
  tail: [0, -Math.PI / 2, -Math.PI / 2],
  oblique: [-.40, .54, .065],
  detail: [-.40, .54, .065],
  intake: [-Math.PI + .46, -.48, -.055],
  bladeDetail: [-Math.PI + .46, -.48, -.055],
  railDetail: [-1.04, -.61, -.06],
} as const
const closeups = {
  detail: { target: [-.29, -.24, .31], halfWidth: 1.06 },
  bladeDetail: { target: [-1.18, .08, -.39], halfWidth: 1.26 },
  railDetail: { target: [1.77, -.67, .04], halfWidth: 1.32 },
} as const
export type BakeView = keyof typeof inspectionAngles | 'sequence' | 'studio'

function capture(progress: number, view: BakeView) {
  const canvas = document.querySelector('canvas')!
  const stage = _roots.get(canvas)!.store.getState()
  if (canvas.width !== width * 2 || canvas.height !== height * 2) {
    throw new Error('Expected double-resolution studio raster, received ' + canvas.width + ' × ' + canvas.height)
  }
  if (stage.frameloop !== 'never') stage.setFrameloop('never')
  useShowcase.setState({ heroProgress: progress, explodeProgress: progress, reducedMotion: false })
  stage.advance(progress * 2, false)
  const inspection = view !== 'sequence' && view !== 'studio'
  if (inspection) {
    const product = stage.scene.getObjectByName('RTX_5070_FE')!
    const pivot = product.parent!
    const [pitch, yaw, roll] = inspectionAngles[view]
    pivot.rotation.set(pitch, yaw, roll, 'ZXY')
    pivot.scale.setScalar(1)
    pivot.updateWorldMatrix(true, true)
    const bounds = new Box3().setFromObject(product, true)
    const center = bounds.getCenter(new Vector3())
    const size = bounds.getSize(new Vector3())
    const closeup = view === 'detail' || view === 'bladeDetail' || view === 'railDetail' ? closeups[view] : undefined
    const halfWidth = closeup?.halfWidth ?? Math.max(size.x, size.y * width / height) * .54
    if (closeup) product.localToWorld(center.fromArray(closeup.target))
    const halfHeight = halfWidth * height / width
    const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, .07, 70)
    camera.position.set(center.x, center.y, center.z + 11.2)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    stage.gl.render(stage.scene, camera)
  }
  ctx.clearRect(0, 0, width, height)
  if (view !== 'sequence') {
    const orthographicPlate = ['front', 'rear', 'power', 'pcie', 'io', 'tail'].includes(view)
    ctx.fillStyle = view === 'studio' ? '#121711' : orthographicPlate ? '#f7f7f5' : '#1b1d1e'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.drawImage(canvas, 0, 0, width, height)
  const anchor = mode === 'explode' ? {
    x: Number((Number(leaders.current.dot.getAttribute('cx')) / width).toFixed(6)),
    y: Number((Number(leaders.current.dot.getAttribute('cy')) / height).toFixed(6)),
    label: leaders.current.text.textContent,
  } : undefined
  const data = view === 'sequence' ? output.toDataURL('image/webp', .94) : output.toDataURL('image/png')
  return { data, anchor }
}

function referenceSheet() {
  const sheet = document.createElement('canvas')
  sheet.width = 1440
  sheet.height = 1070
  const ink = sheet.getContext('2d')!
  ink.fillStyle = '#f7f7f5'
  ink.fillRect(0, 0, sheet.width, sheet.height)
  ink.fillStyle = '#20231f'
  ink.font = '600 37px "Microsoft YaHei", sans-serif'
  ink.fillText('GeForce RTX 5070 Founders Edition', 52, 63)
  ink.fillStyle = '#535953'
  ink.font = '21px "Microsoft YaHei", sans-serif'
  ink.fillText('模型六面正投影  ·  各视图独立取景', 54, 103)
  const views = [
    ['front', '鳍片面', 130, 324], ['rear', '双风扇面', 130, 324],
    ['power', '供电侧', 524, 139], ['pcie', 'PCIe 金手指侧', 524, 139],
    ['io', '接口挡板', 738, 230], ['tail', '尾盖', 738, 230],
  ] as const
  for (const [index, [view, label, top, available]] of views.entries()) {
    capture(0, view)
    const pixels = ctx.getImageData(0, 0, width, height).data
    // Discard only the inspection canvas margin, preserving brackets and tabs.
    let left = width, right = 0, first = height, last = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        if (pixels[i] > 235 && pixels[i+1] > 235 && pixels[i+2] > 232) continue
        left = Math.min(left, x); right = Math.max(right, x)
        first = Math.min(first, y); last = Math.max(last, y)
      }
    }
    const sw = right - left + 5, sh = last - first + 5
    const scale = Math.min(614 / sw, available / sh)
    const column = index % 2 === 0 ? 52 : 758
    ink.drawImage(output, left - 2, first - 2, sw, sh, column + (630 - sw * scale) / 2,
      top + (available - sh * scale) / 2, sw * scale, sh * scale)
    ink.fillStyle = '#20231f'
    ink.font = '600 23px "Microsoft YaHei", sans-serif'
    ink.fillText(label, column, top + available + 34)
    ink.fillStyle = '#c9cbc4'
    ink.fillRect(column, top + available + 51, 630, 1)
  }
  return sheet.toDataURL('image/png')
}

declare global {
  interface Window {
    captureSequence?: typeof capture
    captureReferenceSheet?: typeof referenceSheet
  }
}

createRoot(document.getElementById('stage')!).render(
  <WebGLStage mode={mode} preset="obsidian" quality="Ultra" visible={false} ready reducedMotion={false}
    leaders={leaders} hover={{ current: { x: 0, y: 0 } }}
    onReady={() => { window.captureSequence = capture; window.captureReferenceSheet = referenceSheet }}
    onFailure={() => { throw new Error('WebGL context lost during frame baking') }}
  />,
)
