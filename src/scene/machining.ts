import * as T from 'three'

// Offset a closed contour in its own plane. Positive distances point into the
// casting, including along the inside of a window cut through it.
export function milledContour(path: T.Path, hole = false) {
  const points = path.getPoints(14).filter((p, i, a) => !i || p.distanceToSquared(a[i - 1]) > 1e-12)
  if (points[0].distanceToSquared(points[points.length - 1]) < 1e-12) points.pop()
  // Straight runs also need intermediate vertices when the face is cambered.
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i], q = points[(i + 1) % points.length]
    const divisions = Math.ceil(p.distanceTo(q) / .15)
    for (let j = divisions - 1; j > 0; j--) points.splice(i + 1, 0, p.clone().lerp(q, j / divisions))
  }
  const inward = (T.ShapeUtils.isClockWise(points) ? -1 : 1) * (hole ? -1 : 1)
  const offsets = points.map((p, i) => {
    const before = points[(i + points.length - 1) % points.length]
    const after = points[(i + 1) % points.length]
    const a = p.clone().sub(before).normalize(), b = after.clone().sub(p).normalize()
    const tangent = a.clone().add(b).normalize()
    const normal = new T.Vector2(-tangent.y, tangent.x)
    return normal.multiplyScalar(inward / Math.max(0.33, tangent.dot(a)))
  })
  return {
    at(distance: number) {
      return points.map((p, i) => p.clone().addScaledVector(offsets[i], distance))
    },
    // An elliptical quarter-round meets the vertical return and horizontal
    // land tangentially. Analytic normals are independent of facet aspect ratio.
    round(width: number, rise: number, top: number, facet = 0) {
      const pos: number[] = [], uv: number[] = [], normals: number[] = [], index: number[] = []
      // The window was bevel-cut between two small tool radii. Duplicate the
      // 45-degree normal across the straight land to keep both joins tangent.
      const count = points.length, fillet = 1 - facet
      const samples = facet ? 11 : 10
      for (let j = 0; j <= samples; j++) {
        const upper = facet > 0 && j > 5
        const angle = (j - (upper ? 1 : 0)) * Math.PI / 20
        const s = Math.sin(angle), c = Math.cos(angle)
        const offset = width * (fillet * (1 - c) + (upper ? facet : 0))
        const z = top - rise * (fillet * (1 - s) + (upper || !facet ? 0 : facet))
        for (let i = 0; i < count; i++) {
          const p = points[i].clone().addScaledVector(offsets[i], offset)
          const normal = offsets[i].clone().normalize()
          const n = new T.Vector3(-normal.x * rise * c, -normal.y * rise * c, width * s).normalize()
          pos.push(p.x, p.y, z)
          uv.push(p.x * .46, p.y * .46)
          normals.push(n.x, n.y, n.z)
          if (j === samples) continue
          const a = j * count + i, b = j * count + (i + 1) % count
          if (inward > 0) index.push(a, b, a + count, b, b + count, a + count)
          else index.push(a, a + count, b, b, a + count, b + count)
        }
      }
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geometry.setIndex(index)
      return geometry
    },
    // Revolve a cutter cross-section around the contour. Neighboring segments
    // share normals around the corners; each distinct cutter facet keeps its crease.
    bevel(stations: ReadonlyArray<readonly [number, number]>) {
      const xyz: number[] = [], uv: number[] = [], index: number[] = []
      for (let k = 1; k < stations.length; k++) {
        const first = xyz.length / 3
        for (let i = 0; i < points.length; i++) {
          for (const [offset, z] of [stations[k - 1], stations[k]]) {
            const p = points[i].clone().addScaledVector(offsets[i], offset)
            xyz.push(p.x, p.y, z)
            uv.push(p.x * 0.46, p.y * 0.46)
          }
        }
        for (let i = 0; i < points.length; i++) {
          const a = first + i * 2, b = first + ((i + 1) % points.length) * 2
          if (inward > 0) index.push(a, b, b + 1, a, b + 1, a + 1)
          else index.push(a, b + 1, b, a, a + 1, b + 1)
        }
      }
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geometry.setIndex(index)
      geometry.computeVertexNormals()
      return geometry
    },
  }
}

type Relief = (x: number, y: number) => number

// Map the mesh to z + relief(x,y). Applying the inverse transpose of that
// deformation keeps the normal continuous across the cap and its round-over.
export function formSurface(mesh: T.BufferGeometry, relief: Relief) {
  const pos = mesh.getAttribute('position'), normal = mesh.getAttribute('normal')
  const n = new T.Vector3(), e = .0002
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), nz = normal.getZ(i)
    const dx = (relief(x + e, y) - relief(x - e, y)) / (2 * e)
    const dy = (relief(x, y + e) - relief(x, y - e)) / (2 * e)
    n.set(normal.getX(i) - nz * dx, normal.getY(i) - nz * dy, nz).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    pos.setZ(i, pos.getZ(i) + relief(x, y))
  }
  return mesh
}

// Slice the polygon at every contour vertex and at intermediate cross-sections.
// Pairing intersections preserves holes. Rows following the long shoulder give
// it a continuous highlight without subdividing long, thin earcut triangles.
export function formedFace(shape: T.Shape, top: number, relief: Relief, curveSegments = 24) {
  const profile = shape.extractPoints(curveSegments)
  const edges: { low: T.Vector2; high: T.Vector2; dx: number }[] = []
  const levels = new Set<number>()
  for (const loop of [profile.shape, ...profile.holes]) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length]
      levels.add(a.y)
      if (Math.abs(b.y - a.y) < 1e-8) continue
      const [low, high] = a.y < b.y ? [a,b] : [b,a]
      edges.push({ low, high, dx: (high.x - low.x) / (high.y - low.y) })
    }
  }
  const knots = [...levels].sort((a,b) => a-b)
  const rows = [knots[0]]
  for (const y of knots.slice(1)) {
    const last = rows[rows.length - 1]
    if (y - last < 1e-7) continue
    const steps = Math.ceil((y - last) / .036)
    for (let j = 1; j <= steps; j++) rows.push(last + (y - last) * j / steps)
  }
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], index: number[] = []
  const xAt = (edge: typeof edges[number], y: number) => edge.low.x + edge.dx * (y - edge.low.y)
  for (let row = 1; row < rows.length; row++) {
    const bottom = rows[row-1], upper = rows[row], mid = (bottom + upper) / 2
    const active = edges.filter(e => e.low.y < mid && mid < e.high.y).sort((a,b) => xAt(a, mid) - xAt(b, mid))
    for (let i = 0; i + 1 < active.length; i += 2) {
      const l0 = xAt(active[i], bottom), l1 = xAt(active[i], upper)
      const r0 = xAt(active[i+1], bottom), r1 = xAt(active[i+1], upper)
      const width = Math.max(r0-l0, r1-l1)
      const steps = Math.max(1, Math.ceil(width / .11))
      for (let j = 0; j <= steps; j++) {
        const k = positions.length / 3
        const x0 = T.MathUtils.lerp(l0, r0, j / steps), x1 = T.MathUtils.lerp(l1, r1, j / steps)
        positions.push(x0, bottom, top, x1, upper, top)
        normals.push(0,0,1, 0,0,1)
        uvs.push(x0, bottom, x1, upper)
        if (j) index.push(k-2, k, k-1, k, k+1, k-1)
      }
    }
  }
  const mesh = new T.BufferGeometry()
  mesh.setIndex(index)
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  return formSurface(mesh, relief)
}

// One periodically tiled height field drives both slope and roughness, so
// the fine cutting marks modulate reflected light rather than painting it on.
export function machiningMaps(brushFraction = 1) {
  const width = 256, height = 256
  let seed = 817141
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const heightField = new Float32Array(width * height)
  const roughness = new Uint8Array(width * height * 4), normals = new Uint8Array(roughness.length)
  for (let y = 0; y < height; y++) {
    const line = random() - 0.5
    const offsets = Array.from({ length: 10 }, () => random() - 0.5)
    for (let x = 0; x < width; x++) {
      const t = x * offsets.length / width
      const grain = T.MathUtils.lerp(offsets[Math.floor(t)], offsets[(Math.floor(t) + 1) % offsets.length], t % 1)
      const h = (line * .60 + grain * .36) * brushFraction + (random() - .5) * (1 - .96 * brushFraction)
      const i = y * width + x
      heightField[i] = h
      roughness.fill(Math.round(203 + 31 * h), i * 4, i * 4 + 3)
      roughness[i * 4 + 3] = 255
    }
  }
  const at = (x: number, y: number) => heightField[((y + height) % height) * width + (x + width) % width]
  const normal = new T.Vector3()
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      normal.set(at(x - 1, y) - at(x + 1, y), at(x, y - 1) - at(x, y + 1), 1).normalize()
      const i = (y * width + x) * 4
      normals[i] = Math.round((normal.x + 1) * 127.5)
      normals[i + 1] = Math.round((normal.y + 1) * 127.5)
      normals[i + 2] = Math.round((normal.z + 1) * 127.5)
      normals[i + 3] = 255
    }
  }
  const texture = (bytes: Uint8Array) => {
    const map = new T.DataTexture(bytes, width, height)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 4
    map.needsUpdate = true
    return map
  }
  return { roughness: texture(roughness), normal: texture(normals) }
}

// A folded aluminum fin has two blackened cheeks and a short exposed,
// chamfered edge facing the viewer. Long parallel edges share their draw call.
export function foldedFin(halfHeight: number, throughFlow: boolean) {
  // Above the PCB only the shallow ribs of the backplate run vertically.
  // The deep bank below the PCB runs lengthwise to the bracket instead.
  const back = throughFlow ? -.202 : .200
  const section = [
    [-0.0071, back], [0.0071, back], [0.0071, 0.204],
    [0.0040, 0.219], [-0.0013, 0.223], [-0.0060, 0.216], [-0.0071, 0.203],
  ]
  // A shallow lean across the depth narrows the straight-on sightline through
  // the open exhaust. Looking along the passages still reveals the far rotor.
  if (throughFlow) for (const point of section) point[0] += .027 * Math.max(0, (.204 - point[1]) / .406)
  const pos: number[] = [], colors: number[] = []
  const finish = [0.05, 0.048, 0.35, 0.98, 0.82, 0.21, 0.043]
  for (let i = 0; i < section.length; i++) {
    const [x, z] = section[i], [xx, zz] = section[(i + 1) % section.length]
    pos.push(x, -halfHeight, z, x, halfHeight, z, xx, halfHeight, zz,
      x, -halfHeight, z, xx, halfHeight, zz, xx, -halfHeight, zz)
    for (let j = 0; j < 18; j++) colors.push(finish[i])
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i < section.length - 1; i++) {
      const face = side < 0 ? [0, i, i + 1] : [0, i + 1, i]
      for (const k of face) {
        pos.push(section[k][0], side * halfHeight, section[k][1])
        colors.push(0.24, 0.24, 0.24)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
