import { fanBladePoint } from './fanProfile'

type Project = (x: number, y: number, z: number) => number[]
const spanSteps = 17, chordSteps = 12
const profile = Array.from({ length: (spanSteps + 1) * (chordSteps + 1) }, (_, i) => {
  const station = Math.floor(i / (chordSteps + 1)) / spanSteps
  const span = (1 - Math.cos(station * Math.PI)) / 2
  const chord = (1 - Math.cos((i % (chordSteps + 1)) / chordSteps * Math.PI)) / 2
  const [x, y, z] = fanBladePoint(span, chord)
  const a = fanBladePoint(Math.max(0, span - .002), chord)
  const b = fanBladePoint(Math.min(1, span + .002), chord)
  const d = fanBladePoint(span, Math.max(0, chord - .002))
  const e = fanBladePoint(span, Math.min(1, chord + .002))
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = e[0] - d[0], vy = e[1] - d[1], vz = e[2] - d[2]
  const nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx
  const length = Math.hypot(nx, ny, nz) * (nz < 0 ? -1 : 1)
  return { x: x*98, y: y*98, z: z*98, nx: nx/length, ny: ny/length, nz: nz/length }
})

const triangles: number[] = []
for (let i = 0; i < spanSteps; i++)
  for (let j = 0; j < chordSteps; j++) {
    const a = i * (chordSteps + 1) + j, b = a + chordSteps + 1
    triangles.push(a, b, a+1, a+1, b, b+1)
  }

// A small depth-buffered tile keeps the overlapping blade roots and the rolled
// tips in the right order at grazing angles. Light is interpolated continuously
// between the sampled normals, so there are no rings between span stations.
export function softwareRotor(fixedCamera: boolean) {
  const density = 1.8, side = 348, half = side / 2
  const tile = document.createElement('canvas')
  tile.width = tile.height = side
  const ctx = tile.getContext('2d', { willReadFrequently: true })!
  const image = ctx.createImageData(side, side), pixels = image.data
  const depths = new Float32Array(side * side)
  const vertices = profile.map(() => ({x: 0, y: 0, z: 0, tone: 0}))
  const phases = new Map<number, HTMLCanvasElement>()
  const paintTriangle = (ia: number, ib: number, ic: number, wire: boolean) => {
    const a = vertices[ia], b = vertices[ib], d = vertices[ic]
    const bx = b.x-a.x, by = b.y-a.y, dx = d.x-a.x, dy = d.y-a.y
    const det = bx*dy - by*dx
    if (Math.abs(det) < .001) return
    const left = Math.max(0, Math.ceil(Math.min(a.x,b.x,d.x)-.5))
    const right = Math.min(side-1, Math.floor(Math.max(a.x,b.x,d.x)-.5))
    const top = Math.max(0, Math.ceil(Math.min(a.y,b.y,d.y)-.5))
    const bottom = Math.min(side-1, Math.floor(Math.max(a.y,b.y,d.y)-.5))
    const du = dy/det, dv = -by/det
    for (let y = top; y <= bottom; y++) {
      let u = ((left+.5-a.x)*dy - (y+.5-a.y)*dx)/det
      let v = ((y+.5-a.y)*bx - (left+.5-a.x)*by)/det
      let at = y*side+left
      for (let x = left; x <= right; x++, at++, u+=du, v+=dv) {
        if (u < 0 || v < 0 || u+v > 1) continue
        const z = a.z + u*(b.z-a.z) + v*(d.z-a.z)
        if (z < depths[at]) continue
        depths[at] = z
        const tone = wire ? (Math.min(u,v,1-u-v)<.055 ? 134 : 32) : a.tone + u*(b.tone-a.tone) + v*(d.tone-a.tone)
        const index = at*4
        pixels[index] = tone
        pixels[index+1] = tone + (wire ? 20 : 1)
        pixels[index+2] = tone + (wire ? 31 : 4)
        pixels[index+3] = 255
      }
    }
  }
  return (c: CanvasRenderingContext2D, project: Project, x: number, y: number, scale: number,
    phase: number, wire: boolean) => {
    // Thermal has a fixed camera. All seven vanes are identical, so one
    // blade pitch covers the complete rotation, shared by both impellers.
    const bladePitch = 2 * Math.PI / 7
    const key = ((Math.round(phase / bladePitch * 32) % 32) + 32) % 32
    const size = side * scale / density
    const cached = fixedCamera && phases.get(key)
    if (cached) {
      c.drawImage(cached, x-size/2, y-size/2, size, size)
      return
    }
    if (fixedCamera) phase = key / 32 * bladePitch
    pixels.fill(0)
    depths.fill(-Infinity)
    for (let j = 0; j < 7; j++) {
      const a = phase + j*2*Math.PI/7, ca = Math.cos(a), sa = Math.sin(a)
      for (let i = 0; i < profile.length; i++) {
        const v = profile[i], out = vertices[i]
        const [sx, sy, sz] = project(ca*v.x-sa*v.y, -sa*v.x-ca*v.y, 5.5-v.z)
        const [nx, ny, nz] = project(ca*v.nx-sa*v.ny, -sa*v.nx-ca*v.ny, -v.nz)
        const rx = 2*nx*nz, ry = 2*ny*nz
        const bounce = Math.max(0, -.32*nx + .62*ny + .4*nz)
        const key = Math.exp(-((rx+.49)**2)/.27 - (ry-.39)**2/.39)
        const rim = Math.exp(-((rx-.68)**2)/.11 - (ry+.14)**2/.58)
        out.x = half + sx*density
        out.y = half - sy*density
        out.z = sz
        out.tone = 17 + 17*bounce + 38*key + 21*rim
      }
      for (let i = 0; i < triangles.length; i += 3)
        paintTriangle(triangles[i], triangles[i+1], triangles[i+2], wire)
    }
    ctx.putImageData(image, 0, 0)
    if (fixedCamera) {
      const snapshot = document.createElement('canvas')
      snapshot.width = snapshot.height = side
      snapshot.getContext('2d')!.drawImage(tile, 0, 0)
      phases.set(key, snapshot)
    }
    c.drawImage(tile, x-size/2, y-size/2, size, size)
  }
}
