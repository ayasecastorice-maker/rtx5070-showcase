import { BufferGeometry, Float32BufferAttribute, LineCurve, Path } from 'three'

// A constant-radius plan bend rolled over a second, shallower radius across
// the thickness. Sample the actual two-dimensional tool profile and its
// ellipse normals so a softbox crosses both bends without a faceted stripe.
export function rolledEnclosureWall(
  path: Path, orientation: number, low: number, high: number,
  roll: number, thickness: number, punched: boolean,
  joint?: { height: number; inset: number; radius: number },
) {
  const contour = path.curves.flatMap((curve, curveIndex) => {
    const segments = curve instanceof LineCurve ? 1 : 28
    return Array.from({ length: segments + 1 }, (_, i) => {
      const p = curve.getPoint(i / segments), tangent = curve.getTangent(i / segments)
      return { x: p.x, y: p.y, nx: -orientation * tangent.y, ny: orientation * tangent.x }
    }).slice(curveIndex ? 1 : 0)
  })
  const length = [0]
  for (let i = 1; i < contour.length; i++) {
    length[i] = length[i - 1] + Math.hypot(contour[i].x - contour[i - 1].x, contour[i].y - contour[i - 1].y)
  }
  type Station = readonly [offset: number, z: number, radialNormal: number, zNormal: number]
  const radius = joint?.radius ?? .027
  // Both mating pieces follow the same quarter ellipse in the side elevation.
  // A hairline clearance separates their independently formed shoulders.
  function seamShift(z: number, x: number) {
    if (!joint) return 0
    const t = Math.min(1, Math.max(0, 1 - Math.min(z - low, high - z) / joint.height))
    const inset = joint.inset * (1 - Math.sqrt(1 - t * t))
    return -Math.sign(x) * (inset + (punched ? .0018 : -.0018))
  }
  const band = (end: number): Station[] => Array.from({ length: 13 }, (_, index) => {
    const angle = (end < 0 ? 12 - index : index) * Math.PI / 24
    const c = Math.cos(angle), s = Math.sin(angle)
    const z = end < 0 ? low + roll - roll * s : high - roll + roll * s
    const n = Math.hypot(roll * c, radius * s)
    return [radius * (c - 1), z, roll * c / n, end * radius * s / n]
  })
  const pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  function ribbon(stations: Station[]) {
    const first = pos.length / 3, stride = contour.length
    for (const [offset, z, nr, nz] of stations) {
      for (let j = 0; j < stride; j++) {
        const { x, y, nx, ny } = contour[j]
        const atSeam = joint && (j === 0 || (punched && j === stride - 1))
        pos.push(x + nx * offset + (atSeam ? seamShift(z, x) : 0), y + ny * offset, z)
        normal.push(nx * nr, ny * nr, nz)
        uv.push(length[j] * .48, z * .48)
      }
    }
    for (let row = 1; row < stations.length; row++) {
      for (let j = 1; j < stride; j++) {
        const a = first + (row - 1) * stride + j - 1, b = a + 1, c = a + stride, d = c + 1
        if (orientation < 0) index.push(a, b, d, a, d, c)
        else index.push(a, d, b, a, c, d)
      }
    }
  }
  const lower = band(-1), upper = band(1)
  const flat: Station[] = []
  // The rounded joint is taller than the small roll on the two outer rail
  // sections. Sample the seam even where the rail itself is still flat.
  if (joint && joint.height > roll) {
    for (const end of [-1, 1]) {
      for (let i = 0; i <= 10; i++) {
        const t = end < 0 ? i / 10 : 1 - i / 10
        if (!t) continue
        const d = roll + t * (joint.height - roll)
        flat.push([0, end < 0 ? low + d : high - d, 1, 0])
      }
    }
  }
  const outer = [...lower, ...flat, ...upper]
  const liner = (surface: Station[]): Station[] =>
    [...surface].reverse().map(([, z]) => [-thickness, z, -1, 0])
  if (punched) {
    ribbon(lower)
    ribbon(upper)
    ribbon(liner(upper))
    ribbon(liner(lower))
  } else {
    ribbon(outer)
    ribbon(liner(outer))
  }
  ribbon([[-radius, high, 0, 1], [-thickness, high, 0, 1]])
  ribbon([[-thickness, low, 0, -1], [-radius, low, 0, -1]])
  if (joint) {
    // Expose the real thickness of the pressed-in panel and mating casting
    // around the seam. The deeper black shoulder reveals more of this wall.
    for (const point of punched ? [contour[0], contour.at(-1)!] : [contour[0]]) {
      const first = pos.length / 3
      const outwardX = (punched ? 1 : -1) * Math.sign(point.x)
      for (const [offset, z] of outer) {
        const x = point.x + seamShift(z, point.x)
        const z0 = Math.max(low, z - .0002), z1 = Math.min(high, z + .0002)
        const slope = (seamShift(z1, point.x) - seamShift(z0, point.x)) / (z1 - z0)
        const nx = outwardX / Math.hypot(1, slope)
        for (const depth of [offset, -thickness]) {
          pos.push(x, point.y + point.ny * depth, z)
          normal.push(nx, 0, -nx * slope)
          uv.push(x * .48, z * .48)
        }
      }
      for (let row = 1; row < outer.length; row++) {
        const a = first + (row - 1) * 2
        if (outwardX * point.ny < 0) index.push(a, a + 1, a + 3, a, a + 3, a + 2)
        else index.push(a, a + 3, a + 1, a, a + 2, a + 3)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
}

// Blend the panel's rounded-rectangle opening into a smaller throat parallel
// to the tilted plug. Opposite walls therefore have different depths and
// the tail wall becomes the long scoop seen from the power-cable side.
export function powerRecessSurface(mouth: Path, throat: Path, faceY: number, connectorX: number, connectorY: number) {
  const outside = mouth.getPoints(10).slice(0, -1)
  const inside = throat.getPoints(10).slice(0, -1)
  const pos: number[] = [], uv: number[] = [], index: number[] = []
  const steps = 20, count = outside.length
  for (let row = 0; row <= steps; row++) {
    const t = row / steps
    // A short parabolic fillet meets the planar shell tangentially, then
    // continues down the drafted wall with no break in its first derivative.
    const blend = .15
    const depth = (t < blend ? t * t / (2 * blend) : t - blend / 2) / (1 - blend / 2)
    for (let i = 0; i < count; i++) {
      const a = outside[i], b = inside[i]
      const x = a.x + (b.x - a.x) * t, z = a.y + (b.y - a.y) * t
      const innerY = connectorY + .75 * (b.x - connectorX) + .014
      pos.push(x, faceY + (innerY - faceY) * depth, z)
      uv.push(x, z)
      if (row === steps) continue
      const k = row * count + i, next = row * count + (i + 1) % count
      index.push(k, next, next + count, k, next + count, k + count)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const normals = geometry.getAttribute('normal')
  for (let i = 0; i < count; i++) normals.setXYZ(i, 0, -1, 0)
  return geometry
}
