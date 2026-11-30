// A small normal map for the 2D fallback. The chamfer is lit again when the
// camera moves, while the outline and distance-to-edge field stay in object space.
const width = 1016,
  height = 420,
  pixelsPerUnit = 2
const directions = 96,
  slopes = 40,
  diagonal = Math.SQRT2

export function machinedEdge(outline: Path2D, pockets: Path2D, facing: number) {
  const tile = document.createElement('canvas')
  tile.width = width
  tile.height = height
  const ctx = tile.getContext('2d', { willReadFrequently: true })!
  ctx.setTransform(pixelsPerUnit, 0, 0, pixelsPerUnit, width / 2, height / 2)
  ctx.fill(outline, 'evenodd')
  const output = ctx.getImageData(0, 0, width, height)
  ctx.clearRect(-width/2, -height/2, width, height)
  ctx.lineWidth = 3
  ctx.stroke(pockets)
  const pocketRims = ctx.getImageData(0, 0, width, height).data
  const distance = new Float32Array(width * height)
  for (let i = 0; i < distance.length; i++) {
    const coverage = output.data[i * 4 + 3] / 255
    distance[i] = coverage === 1 ? 1e4 : coverage
  }
  for (let i = width + 1; i < distance.length - width; i++)
    distance[i] = Math.min(
      distance[i],
      distance[i - 1] + 1,
      distance[i - width] + 1,
      distance[i - width - 1] + diagonal,
      distance[i - width + 1] + diagonal,
    )
  for (let i = distance.length - width - 2; i > width; i--)
    distance[i] = Math.min(
      distance[i],
      distance[i + 1] + 1,
      distance[i + width] + 1,
      distance[i + width + 1] + diagonal,
      distance[i + width - 1] + diagonal,
    )

  const addresses: number[] = [],
    normalIndices: number[] = []
  for (let i = 2 * width + 2; i < distance.length - 2 * width; i++) {
    if (!distance[i]) continue
    const x = ((i % width) + .5 - width / 2) / pixelsPerUnit
    const y = (Math.floor(i / width) + .5 - height / 2) / pixelsPerUnit
    const d = distance[i] / pixelsPerUnit
    const qx = Math.abs(x) - 228, qy = Math.abs(y) - 78
    const outerDistance = 20.5 - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
    const radius = pocketRims[i*4+3] ? 1.12 : outerDistance < d + .65 ? 3.35 : 2.68
    const u = x / 37, v = y / 29
    const centerWeight = Math.exp(-(u*u + v*v))
    if (d >= radius && centerWeight < .025) {
      output.data[i * 4 + 3] = 0
      continue
    }
    // Average over a few texels to keep shallow corner normals continuous.
    const dx = distance[i - 2] - distance[i + 2]
    const dy = distance[i - 2 * width] - distance[i + 2 * width]
    const length = Math.hypot(dx, dy) || 1
    // An elliptical cutting radius blends into the shallow saddle at the
    // crossing. Its analytic derivative also shades the land between the edges.
    const sine = Math.max(0, 1 - d / radius)
    const cosine = Math.sqrt(1 - sine * sine)
    const saddle = u*u - v*v
    const nx = sine * dx / length - cosine * (4.6/37) * centerWeight * u * (1 - saddle)
    const ny = sine * dy / length + cosine * (4.6/29) * centerWeight * v * (1 + saddle)
    const direction = Math.round((Math.atan2(ny, nx) * directions) / (Math.PI * 2))
    const slope = Math.min(slopes - 1, Math.round(Math.atan2(Math.hypot(nx, ny), cosine) * (slopes - 1) / (Math.PI/2)))
    addresses.push(i * 4)
    normalIndices.push(slope * directions + ((direction + directions) % directions))
    output.data[i * 4 + 3] *= Math.max(.55 * centerWeight, Math.min(1, (radius - d) * 2.2))
  }
  const offsets = Uint32Array.from(addresses),
    indices = Uint16Array.from(normalIndices)
  const normals: [number, number, number][] = []
  // Steep return, face-milled chamfer and the slight roll onto the broad face.
  for (let s = 0; s < slopes; s++) {
    const tilt = s * (Math.PI / 2) / (slopes - 1)
    for (let j = 0; j < directions; j++) {
      const azimuth = (j * Math.PI * 2) / directions
      normals.push([
        Math.sin(tilt) * Math.cos(azimuth),
        Math.sin(tilt) * Math.sin(azimuth),
        Math.cos(tilt) * facing,
      ])
    }
  }
  const tones = new Uint8ClampedArray(normals.length)
  let lastPitch = NaN,
    lastYaw = NaN,
    lastRoll = NaN,
    lastTitanium = false
  return (
    c: CanvasRenderingContext2D,
    pitch: number,
    yaw: number,
    roll: number,
    titanium: boolean,
    project: (x: number, y: number, z: number) => number[],
  ) => {
    if (pitch !== lastPitch || yaw !== lastYaw || roll !== lastRoll || titanium !== lastTitanium) {
      lastPitch = pitch
      lastYaw = yaw
      lastRoll = roll
      lastTitanium = titanium
      for (let i = 0; i < normals.length; i++) {
        const [nx, ny, nz] = project(...normals[i])
        // Reflect the eye ray into two stationary strip lights and a broad overhead bounce.
        const rx = 2 * nx * nz,
          ry = 2 * ny * nz
        const key = Math.exp(-((rx + 0.53) ** 2) / 0.045 - (ry - 0.3) ** 2 / 0.66)
        const rim = Math.exp(-((rx - 0.75) ** 2) / 0.021 - (ry + 0.12) ** 2 / 0.58)
        const overhead = Math.max(0, Math.min(1, (ry - 0.38) * 2.4))
        tones[i] = 38 + 32 * Math.max(0, ny) + 137 * key + 148 * rim + 70 * overhead + (titanium ? 22 : 0)
      }
      for (let i = 0; i < indices.length; i++) {
        const channel = tones[indices[i]],
          off = offsets[i]
        output.data[off] = channel
        output.data[off + 1] = channel
        output.data[off + 2] = channel + 2
      }
      ctx.putImageData(output, 0, 0)
    }
    c.drawImage(
      tile,
      -width / (2 * pixelsPerUnit),
      -height / (2 * pixelsPerUnit),
      width / pixelsPerUnit,
      height / pixelsPerUnit,
    )
  }
}
