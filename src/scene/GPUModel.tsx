import * as T from 'three'
import { fanBladePoint } from './fanProfile'
import { edgeContacts, contactPitch, contactWidth, contactRoot, contactEnd, edgeBanks, bevelStart, insertionEdge, tabOutline } from './pcieEdge'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createThermalUniforms, finishSurface, type StudioPreset } from './shaders'
import { foldedFin, formedFace, formSurface, machiningMaps, milledContour } from './machining'
import { powerRecessSurface, rolledEnclosureWall } from './enclosureSurface'

type Metal = T.MeshStandardMaterial
type Part = 'frame' | 'back' | 'cooler' | 'fans' | 'board' | 'die'
const parts: Part[] = ['frame', 'back', 'cooler', 'fans', 'board', 'die']
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp
const turn = Math.PI * 2
export const assembledPCBOffsetZ = -.085

function roundedPath(path: T.Path, x: number, y: number, w: number, h: number, r: number) {
  path.moveTo(x + r, y)
  path.lineTo(x + w - r, y)
  path.quadraticCurveTo(x + w, y, x + w, y + r)
  path.lineTo(x + w, y + h - r)
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  path.lineTo(x + r, y + h)
  path.quadraticCurveTo(x, y + h, x, y + h - r)
  path.lineTo(x, y + r)
  path.quadraticCurveTo(x, y, x + r, y)
}

function frameRing(w: number, h: number, r: number, thickness: number, depth: number, bevel: number) {
  const path = new T.Shape(),
    hole = new T.Path()
  roundedPath(path, -w / 2, -h / 2, w, h, r)
  roundedPath(
    hole,
    -w / 2 + thickness,
    -h / 2 + thickness,
    w - thickness * 2,
    h - thickness * 2,
    Math.max(0.02, r - thickness),
  )
  path.holes.push(hole)
  return new T.ExtrudeGeometry(path, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  })
}

function cylinder(radius: number, depth: number, segments = 64) {
  return new T.CylinderGeometry(radius, radius, depth, segments).rotateX(Math.PI / 2)
}

function turnedProfile(section: number[][], segments: number) {
  return new T.LatheGeometry(section.map(([r, z]) => new T.Vector2(r, z)), segments).rotateX(Math.PI / 2)
}

function turnedHub() {
  const profile = [[.298, .081]]
  for (let i = 0; i <= 8; i++) {
    const bevel = i * Math.PI / 16
    profile.push([.285 + .013 * Math.cos(bevel), .093 + .013 * Math.sin(bevel)])
  }
  for (let i = 1; i <= 14; i++) {
    const radius = .285 * (1 - i / 14)
    profile.push([radius, .106 + .0025 * (1 - (radius / .285) ** 2)])
  }
  const cap = turnedProfile(profile, 112)
  // The derivative of the lathe position in the angular direction gives the
  // polishing tangent, including at the UV seam and each copy of the pole.
  // Derivatives reconstructed from a triangle's polar UVs jump at every spoke.
  const uv = cap.getAttribute('uv'), pos = cap.getAttribute('position')
  const tangents = new Float32Array(4 * uv.count)
  for (let i = 0; i < uv.count; i++) {
    const angle = turn * uv.getX(i)
    tangents.set([Math.cos(angle), Math.sin(angle), 0, -1], 4 * i)
    uv.setY(i, Math.hypot(pos.getX(i), pos.getY(i)) / .298)
  }
  cap.setAttribute('tangent', new T.BufferAttribute(tangents, 4))
  return cap
}

function turningMarks() {
  // The radial UV of the hub maps one row to one radius on both rotors.
  // Filtering the fine ridges prevents interference patterns at page scale.
  const size = 256, rows = new Uint8Array(size * 4)
  for (let i = 0; i < size; i++) {
    const radialPhase = turn * i / size
    const slope = .16 * Math.sin(61 * radialPhase) + .045 * Math.sin(97 * radialPhase)
    const length = Math.hypot(1, slope)
    rows.set([128, Math.round(127.5 * (1 + slope / length)), Math.round(127.5 * (1 + 1 / length)), 255], i * 4)
  }
  const texture = new T.DataTexture(rows, 1, size)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// Fine molded texture on the rotor is isotropic. The hub uses separate,
// circumferential turning marks so the two finishes respond differently to light.
function bladeGrain() {
  const size = 256, samples = new Uint8Array(size * size)
  let seed = 4139
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    samples[i] = seed >>> 24
  }
  const pixels = new Uint8Array(samples.length * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      pixels[i * 4] = 128 + .20 * (samples[y * size + (x + 1) % size] - samples[i])
      pixels[i * 4 + 1] = 128 + .20 * (samples[((y + 1) % size) * size + x] - samples[i])
      pixels[i * 4 + 2] = pixels[i * 4 + 3] = 255
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

function torxHead() {
  const outline = new T.Shape()
  outline.absarc(0, 0, .043, 0, turn, false)
  const recess = new T.Path()
  for (let i = 0; i < 48; i++) {
    const a = turn * i / 48
    const r = .0164 + .0045 * Math.cos(6 * a)
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    if (i === 0) recess.moveTo(x, y)
    else recess.lineTo(x, y)
  }
  recess.closePath()
  outline.holes.push(recess)
  return new T.ExtrudeGeometry(outline, {
    depth: .012, bevelEnabled: true, bevelSize: .0008, bevelThickness: .0008, bevelSegments: 1, curveSegments: 16,
  }).rotateY(Math.PI)
}

function lettering(words: string, weight: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#eeeeea'
  ctx.font = `${weight} 90px Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const inkWidth = ctx.measureText(words).width
  ctx.translate(512, 0)
  ctx.scale(942 / inkWidth, 1)
  ctx.fillText(words, 0, 67)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// Static same-finish pieces within a moving assembly share one draw call.
function batch(group: T.Group) {
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material)) continue
    child.updateMatrix()
    const original = child.geometry as T.BufferGeometry
    const geometry = original.clone()
    // Keep shared vertices on curved faces. Expanding the fans and casting to
    // triangle soup multiplies the buffer size and repeats vertex shading.
    if (!geometry.index) {
      const count = geometry.getAttribute('position').count
      const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
      for (let i = 0; i < count; i++) indices[i] = i
      geometry.setIndex(new T.BufferAttribute(indices, 1))
    }
    geometry.applyMatrix4(child.matrix)
    for (const key of Object.keys(geometry.attributes))
      if (!['position', 'normal', 'uv', 'color', 'tangent'].includes(key)) geometry.deleteAttribute(key)
    if (!geometry.attributes.uv)
      geometry.setAttribute(
        'uv',
        new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2),
      )
    const groupGeometries = batches.get(child.material) ?? []
    groupGeometries.push(geometry)
    batches.set(child.material, groupGeometries)
    group.remove(child)
    original.dispose()
  }
  for (const [mat, geometries] of batches) {
    const merged = mergeGeometries(geometries)
    for (const geometry of geometries) geometry.dispose()
    if (merged) group.add(new T.Mesh(merged, mat))
  }
}

function add(parent: T.Group, geom: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geom, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function slab(
  parent: T.Group,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return add(parent, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), mat, x, y, z)
}

function torus(
  parent: T.Group,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  segments = 72,
) {
  return add(parent, new T.TorusGeometry(r, t, 6, segments), mat, x, y, z)
}

function pipe(parent: T.Group, mat: T.Material, pts: T.Vector3[], radius: number, steps = 32) {
  return add(parent, new T.TubeGeometry(new T.CatmullRomCurve3(pts), steps, radius, 6, false), mat)
}

function axialBlade() {
  const pos: number[] = [], colors: number[] = [], uvs: number[] = [], index: number[] = []
  const spans = 24, halfSection = 13, ring = halfSection * 2
  for (let row = 0; row <= spans; row++) {
    const span = .5 - .5 * Math.cos(Math.PI * row / spans)
    for (let j = 0; j < ring; j++) {
      // Close the section around its nose, sampling more densely at the edges.
      const chord = .5 - .5 * Math.cos(j * Math.PI / halfSection)
      const underside = j > halfSection
      const [x, y, z] = fanBladePoint(span, chord, underside)
      pos.push(x, y, z)
      uvs.push(x * 2.1, y * 2.1)
      // Keep the leading radius lit continuously as the surface turns away.
      const shadow = underside
        ? .22 + .78 * (1 - Math.min(1, chord / .095)) ** 2
        : 1 - .38 * chord ** 3 * (1 - .48 * span)
      colors.push(shadow, shadow, shadow)
      if (row === spans) continue
      const a = row * ring + j, b = row * ring + (j + 1) % ring
      index.push(a, a + ring, b + ring, a, b + ring, b)
    }
  }
  // The end faces are seated inside the hub and tip band. Closing both keeps
  // the moving blade solid when examined edge-on and in the cutaway.
  for (const row of [0, spans]) {
    const end: number[] = []
    for (let j = 0; j < halfSection; j++) {
      const a = row * ring + j, b = a + 1
      const c = row * ring + (ring - j - 1), d = row * ring + (ring - j) % ring
      if (b !== c) end.push(a, b, c)
      if (a !== d) end.push(a, c, d)
    }
    index.push(...(row ? end.reverse() : end))
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Each vent turns from a horizontal shoulder into a 44-degree cut and
// a small radius at the neck. The metal between the two cutouts forms the X.
function ventOutline(side: number) {
  const p = new T.Path()
  p.moveTo(side * 0.147, 0.084)
  p.lineTo(side * 1.002, 0.893)
  p.quadraticCurveTo(side * 1.066, 0.955, side * 1.17, 0.955)
  p.lineTo(side * 2.225, 0.955)
  p.quadraticCurveTo(side * 2.485, 0.955, side * 2.485, 0.705)
  p.lineTo(side * 2.485, -0.705)
  p.quadraticCurveTo(side * 2.485, -0.955, side * 2.225, -0.955)
  p.lineTo(side * 1.17, -0.955)
  p.quadraticCurveTo(side * 1.066, -0.955, side * 1.002, -0.893)
  p.lineTo(side * 0.147, -0.084)
  p.quadraticCurveTo(side * 0.057, 0, side * 0.147, 0.084)
  return p
}

// This edge is shared by the infinity frame and its inset. On the real card
// the graphite folds onto the long edge; no silver rail crosses the triangle.
function traceWaist(p: T.Path, side: number, clearance = 0) {
  const x = (n: number) => side * n, y = (n: number) => side * (n + clearance)
  p.bezierCurveTo(x(1.109), x(1.034), x(1.048), y(1.009), x(.976), y(.942))
  p.lineTo(x(.120), y(.150))
  p.quadraticCurveTo(0, y(.039), x(-.120), y(.150))
  p.lineTo(x(-.976), y(.942))
  p.bezierCurveTo(x(-1.048), y(1.009), x(-1.109), x(1.034), x(-1.205), x(1.034))
}

function insertOutline(side: number, clearance = 0) {
  const p = new T.Shape()
  p.moveTo(side * 1.205, side * 1.034)
  traceWaist(p, side, clearance)
  p.closePath()
  return p
}

function machined(shape: T.Shape, depth: number, bevel: number) {
  return new T.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 3, bevelSize: bevel, bevelThickness: bevel, curveSegments: 12,
  })
}

// The waist is a shallow compound surface. Its saddle dies out before the
// outside perimeter, which mates with the rolled long edges of the enclosure.
function frameRelief(x: number, y: number) {
  return (.009 + .044 * x * x - .073 * y * y) * Math.exp(-3.8 * x * x - 3.6 * y * y)
}

// The recessed graphite island is gently dished. Its broad shoulder turns
// down into the long edge instead of ending at a flat, straight extrusion.
function insertRelief(x: number, y: number) {
  const v = Math.abs(y)
  const shoulder = Math.max(0, (v - .806) / .18)
  const dish = Math.exp(-3.4 * x * x - 8.5 * (v - .59) ** 2)
  return -.014 * dish - .036 * shoulder ** 2
}

function conformEngraving(mesh: T.Mesh, relief: (x: number, y: number) => number) {
  const { width, height } = (mesh.geometry as T.PlaneGeometry).parameters
  mesh.updateMatrix()
  const film = new T.PlaneGeometry(width, height, 14, 3).applyMatrix4(mesh.matrix)
  mesh.geometry.dispose()
  mesh.geometry = formSurface(film, relief)
  mesh.position.set(0, 0, 0)
  mesh.rotation.set(0, 0, 0)
}

function pocketWall(contour: ReturnType<typeof milledContour>, base: number, rim: number,
  relief: (x: number, y: number) => number) {
  const wall = contour.bevel([[0,base], [0,rim]])
  const points = wall.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    if (points.getZ(i) > (base + rim) / 2) points.setZ(i, rim + relief(points.getX(i), points.getY(i)))
  }
  return wall
}

function faceInsert(group: T.Group, side: number, finish: Metal, base: number, top: number) {
  const outline = insertOutline(side, .007), boundary = milledContour(outline)
  const edge = .008
  const cap = formedFace(new T.Shape(boundary.at(edge)), top, insertRelief)
  const wall = pocketWall(boundary, base, top - edge, insertRelief)
  const round = boundary.round(edge, edge, top)
  const angle = side * .50, ca = Math.cos(angle), sa = Math.sin(angle)
  for (const geometry of [cap, wall, formSurface(round, insertRelief)]) {
    const uv = geometry.getAttribute('uv'), pos = geometry.getAttribute('position')
    for (let i = 0; i < uv.count; i++) {
      const x = pos.getX(i), y = pos.getY(i)
      uv.setXY(i, (ca * x + sa * y) * .47, (-sa * x + ca * y) * .62)
    }
    add(group, geometry, finish)
  }
  add(group, new T.ShapeGeometry(outline), finish, 0, 0, base)
}

function frontHousing(frame: T.Group, land: Metal, chamfer: Metal, reveal: Metal) {
  const outside = new T.Shape()
  // Follow both outer lobes and the four arms as one die casting. The
  // embossed center vanishes into the flat perimeter of each cooling window.
  outside.moveTo(1.205, 1.034)
  for (const side of [1, -1]) {
    traceWaist(outside, side)
    const x = (n: number) => -side * n, y = (n: number) => side * n
    outside.lineTo(x(2.293), y(1.034))
    outside.bezierCurveTo(x(2.448), y(1.034), x(2.574), y(.908), x(2.574), y(.753))
    outside.lineTo(x(2.574), y(-.753))
    outside.bezierCurveTo(x(2.574), y(-.908), x(2.448), y(-1.034), x(2.293), y(-1.034))
    outside.lineTo(x(1.205), y(-1.034))
  }
  const rim = milledContour(outside)
  const faceZ = .318, top = new T.Shape(rim.at(.011))
  function round(contour: ReturnType<typeof milledContour>, width: number, rise: number, finish: Metal, facet = 0) {
    add(frame, pocketWall(contour, .212, faceZ - rise, frameRelief), reveal)
    add(frame, formSurface(contour.round(width, rise, faceZ, facet), frameRelief), finish)
  }
  round(rim, .011, .016, land)
  for (const side of [-1, 1]) {
    const vent = ventOutline(side), window = milledContour(vent, true)
    outside.holes.push(vent)
    top.holes.push(new T.Path(window.at(.046)))
    round(window, .046, .044, chamfer, .69)
  }
  add(frame, formedFace(top, faceZ, frameRelief), land)
  add(frame, new T.ShapeGeometry(outside), reveal, 0, 0, .212)
}

// Both faces use the same die-cast infinity frame. On the fan side, a thin
// graphite cheek fills each five-sided window around its circular inlet.
function fanHousing(back: T.Group, land: Metal, bevel: Metal, reveal: Metal, inset: Metal) {
  const casting = new T.Group()
  frontHousing(casting, land, bevel, reveal)
  for (const side of [-1, 1]) {
    const cheek = new T.Shape(ventOutline(side).getPoints(14))
    const inlet = new T.Path()
    const x = side * 1.505, inletRadius = .949, runningRadius = .937
    inlet.absarc(x, 0, inletRadius, 0, turn, true)
    cheek.holes.push(inlet)
    const cheekRise = (u: number, v: number) => {
      const d = Math.max(0, Math.hypot(u - x, v) - inletRadius)
      return .012 * (1 - Math.exp(-16 * d * d))
    }
    add(casting, pocketWall(milledContour(ventOutline(side)), .245, .299, cheekRise), inset)
    add(casting, new T.ShapeGeometry(cheek, 48), inset, 0, 0, .245)
    add(casting, formedFace(cheek, .299, cheekRise, 48), inset)
    // The shallow bellmouth has a real rolled edge and stays clear of the
    // rotating tip band (.931 outer radius) all the way down its throat.
    const lip: number[][] = [[inletRadius,.245], [runningRadius,.245], [runningRadius,.279]]
    for (let i = 1; i <= 10; i++) {
      const angle = i / 10 * Math.PI / 2
      lip.push([inletRadius - (inletRadius-runningRadius) * Math.cos(angle), .279 + .020 * Math.sin(angle)])
    }
    add(casting, turnedProfile(lip, 96), reveal, x)
    faceInsert(casting, side, inset, .217, .292)
  }
  // The photo with the bracket at left and the PCIe contacts below is
  // obtained by turning the card about X, keeping the terminals at -X.
  const faceToCard = new T.Matrix4().makeRotationX(Math.PI)
  faceToCard.setPosition(0, 0, -.10)
  for (const mesh of [...casting.children]) {
    mesh.applyMatrix4(faceToCard)
    back.add(mesh)
  }
}

function socketProfile(center: number, hdmi: boolean, scale = 1) {
  // The two small shoulders on the HDMI shell are distinct from the single
  // diagonal of a full-size DP socket. Round the corners of the stamped lip.
  const profile = hdmi
    ? [[-.146,-.054],[.146,-.054],[.146,.018],[.126,.025],[.105,.055],[-.105,.055],[-.126,.025],[-.146,.018]]
    : [[-.171,-.062],[.171,-.062],[.171,.008],[.115,.062],[-.171,.062]]
  const corners = profile.map(([x, y]) => new T.Vector2(center + x * scale, -.122 + y * scale))
  const shape = new T.Shape()
  for (let i = 0; i < corners.length; i++) {
    const p = corners[i], before = corners[(i + corners.length - 1) % corners.length], after = corners[(i + 1) % corners.length]
    const start = p.clone().addScaledVector(before.clone().sub(p).normalize(), .008 * scale)
    const end = p.clone().addScaledVector(after.clone().sub(p).normalize(), .008 * scale)
    if (i === 0) shape.moveTo(start.x, start.y)
    else shape.lineTo(start.x, start.y)
    shape.quadraticCurveTo(p.x, p.y, end.x, end.y)
  }
  shape.closePath()
  return shape
}

function connectorBracket(back: T.Group, steel: Metal, edge: Metal, dark: Metal, tongue: Metal, gold: Metal) {
  // Looking at the outputs, +Y points toward the two PCI retention fingers.
  const bracket = new T.Group()
  bracket.name = 'IO_Bracket'
  bracket.position.x = -2.584
  bracket.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(v(0, 1, 0), v(0, 0, -1), v(-1, 0, 0)))
  const perimeter = new T.Shape([
    [-1.03,-.342],[.922,-.342],[.958,-.310],[1.360,-.310],[1.398,-.268],[1.535,-.268],
    [1.535,-.110],[1.424,-.110],[1.337,-.025],[1.337,.021],[1.424,.108],[1.535,.108],
    [1.535,.267],[1.397,.267],[1.359,.328],[.959,.328],[.919,.369],[-1.03,.369],
  ].map(([u, w]) => new T.Vector2(u, w)))
  // The sockets and fins sit on the drawn-in face of a single stamping. A
  // rolled shoulder blends its floor into the flat retention fingers.
  const draw = new T.Shape()
  roundedPath(draw, -.944, -.316, 1.887, .641, .078)
  const shoulder = milledContour(draw)
  const tray = new T.Shape(shoulder.at(.024))
  perimeter.holes.push(draw)
  add(bracket, shoulder.bevel([[0,.031],[.004,.030],[.009,.027],[.016,.019],[.021,.015],[.024,.014]]), steel)
  for (let i = 0; i < 4; i++) {
    const u = -.646 + i * .441, hdmi = i === 3
    const aperture = socketProfile(u, hdmi, 1.085)
    tray.holes.push(aperture)
    const shell = socketProfile(u, hdmi, 1.045)
    shell.holes.push(socketProfile(u, hdmi, .95))
    add(bracket, machined(shell, .084, .0015), edge, 0, 0, -.079)
    add(bracket, new T.ShapeGeometry(aperture), dark, 0, 0, -.083)
    const tongueY = hdmi ? -.124 : -.112
    const tongueWidth = hdmi ? .192 : .230
    slab(bracket, tongue, u, tongueY, -.044, tongueWidth, .013, .071, .0025)
    // The contact rows lie on opposite sides of the insulating tongue.
    // Both sit behind its leading edge and alternate across the port.
    for (let row = 0; row < 2; row++) {
      const count = hdmi && row === 1 ? 9 : 10
      const pitch = (tongueWidth - .028) / 10
      for (let contact = 0; contact < count; contact++) {
        const x = u + (contact - (count - 1) / 2 + (hdmi ? 0 : row * .5 - .25)) * pitch
        slab(bracket, gold, x, tongueY + (row ? .0064 : -.0064), -.044, .0046, .0018, .048)
      }
    }
    const ventX = -.587 + i * .397
    const vent = new T.Path()
    roundedPath(vent, ventX - .180, .006, .360, .284, .013)
    tray.holes.push(vent)
    for (let rib = 0; rib < 11; rib++)
      slab(bracket, edge, ventX + (rib - 5) * .032, .149, -.058, .007, .290, .102)
  }
  slab(bracket, dark, 0, .148, -.125, 1.70, .301, .010)
  for (const u of [-.843, .849]) {
    for (const w of [-.240, .248]) {
      const bore = new T.Path()
      bore.absarc(u, w, .048, 0, turn, true)
      tray.holes.push(bore)
      add(bracket, turnedProfile([[.048,.014],[.046,.013],[.040,.006],[.038,.005]], 32), edge, u, w)
      add(bracket, cylinder(.043, .010, 32), dark, u, w, .000)
      add(bracket, torxHead().rotateY(Math.PI), edge, u, w, .005)
    }
  }
  add(bracket, new T.ExtrudeGeometry(perimeter, {
    depth: .014, curveSegments: 6, bevelEnabled: false,
  }), steel, 0, 0, .017)
  add(bracket, new T.ExtrudeGeometry(tray, {
    depth: .011, curveSegments: 6, bevelEnabled: false,
  }), steel, 0, 0, .003)
  // A two-slot mounting flange folds toward the chassis. Its open-ended
  // retention notch and through-hole are visible when viewed down the card.
  const flange = new T.Shape()
  flange.moveTo(-.340, .045)
  flange.lineTo(.367, .045)
  flange.lineTo(.367, .202)
  flange.quadraticCurveTo(.367, .216, .352, .216)
  flange.lineTo(.218, .216)
  flange.lineTo(.218, .148)
  flange.absarc(.169, .148, .049, 0, Math.PI, true)
  flange.lineTo(.120, .216)
  flange.lineTo(-.326, .216)
  flange.quadraticCurveTo(-.340, .216, -.340, .202)
  flange.closePath()
  const hole = new T.Path()
  hole.absellipse(-.162, .145, .042, .053, 0, turn, true, 0)
  flange.holes.push(hole)
  const foldBasis = new T.Matrix4().makeBasis(v(0,1,0), v(0,0,1), v(1,0,0))
  add(bracket, new T.ExtrudeGeometry(flange, {
    depth: .014, bevelEnabled: false, curveSegments: 12,
  }).applyMatrix4(foldBasis), steel, -1.058)
  const fold = new T.Shape()
  fold.absarc(-1.030, .045, .028, Math.PI, 1.5 * Math.PI, false)
  fold.absarc(-1.030, .045, .014, 1.5 * Math.PI, Math.PI, true)
  fold.closePath()
  add(bracket, new T.ExtrudeGeometry(fold, {
    depth: .707, bevelEnabled: false, curveSegments: 10,
  }).rotateX(Math.PI / 2), steel, 0, .367)
  batch(bracket)
  back.add(bracket)
}

function enclosureEdges(frame: T.Group, finish: Metal, panel: Metal, socket: Metal, dark: Metal, pin: Metal) {
  const join = 1.05, outerY = 1.046, halfLength = 2.586
  const corner = .277, thickness = .038, low = -.399, high = .299
  const roll = .045
  const flatLow = low + roll, flatHigh = high - roll
  const connectorX = .491, connectorY = -.913
  const sideJoint = (side: number) => side < 0
    ? { height: .108, inset: .095 }
    : { height: .050, inset: .041 }
  const plate = (outline: T.Shape, origin: number, depth = thickness) => {
    const g = new T.ExtrudeGeometry(outline, {
      depth, bevelEnabled: false, curveSegments: 16,
    })
    const pos = g.getAttribute('position'), uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - origin) * .48, pos.getY(i) * .48)
    return g
  }
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      const arc = new T.Path()
      const seam = end < 0 && side > 0 ? 1.66 : join
      const xy = (x: number, y: number) => [end * x, side * y] as const
      arc.moveTo(...xy(seam, outerY))
      arc.lineTo(...xy(halfLength - corner, outerY))
      const cx = halfLength - corner, cy = outerY - corner
      const k = .55228475
      if (end < 0) {
        // Narrow flanges land behind the stamped bracket. A full corner return
        // here would extend into the outermost DP and HDMI openings.
        arc.bezierCurveTo(...xy(cx + .095, outerY), ...xy(halfLength - .124, .978), ...xy(halfLength - .048, .978))
        arc.lineTo(...xy(halfLength, .978))
      } else {
        arc.bezierCurveTo(...xy(cx + k * corner, outerY), ...xy(halfLength, cy + k * corner), ...xy(halfLength, cy))
      }
      add(frame, rolledEnclosureWall(arc, side * end, low, high, roll, thickness, false,
        { ...sideJoint(side), radius: .027 }), finish)
    }
  }
  for (const side of [-1, 1]) {
    const strip = new T.Shape()
    const start = side > 0 ? -1.66 : -join
    const path = new T.Path()
    path.moveTo(start, side * outerY)
    path.lineTo(join, side * outerY)
    const joint = sideJoint(side)
    const panelDepth = side < 0 ? .064 : thickness
    const panelRadius = side < 0 ? .052 : .030
    add(frame, rolledEnclosureWall(path, side, low, high, joint.height, panelDepth, true,
      { ...joint, radius: panelRadius }), panel)
    strip.moveTo(start + .0018, low + joint.height)
    strip.lineTo(join - .0018, low + joint.height)
    strip.lineTo(join - .0018, high - joint.height)
    strip.lineTo(start + .0018, high - joint.height)
    strip.closePath()
    for (const height of [-.044, .060]) {
      const slot = new T.Path()
      roundedPath(slot, side < 0 ? -.869 : -.892, height - .036, side < 0 ? 1.13 : 1.78, .072, .024)
      // A small inside radius turns the light from the painted face into the
      // throat without the white rectangular outlines of a polished trim.
      const lip = milledContour(slot, true)
      const radius = .0065
      strip.holes.push(new T.Path(lip.at(radius)))
      const stations: [number, number][] = [[0, side * thickness]]
      for (let i = 0; i <= 8; i++) {
        const t = Math.PI / 2 * i / 8
        stations.push([radius * (1 - Math.cos(t)), side * radius * (1 - Math.sin(t))])
      }
      add(frame, lip.bevel(stations).rotateX(Math.PI / 2), panel, 0, side * outerY, 0)
    }
    if (side < 0) {
      const recess = new T.Path()
      roundedPath(recess, .326, -.282, .541, .432, .040)
      strip.holes.push(recess)
      const throat = new T.Path()
      roundedPath(throat, .392, -.261, .210, .389, .019)
      add(frame, powerRecessSurface(recess, throat, -outerY, connectorX, connectorY), panel)
    } else {
      const pciSlot = new T.Path()
      roundedPath(pciSlot, -1.637, .152, 2.145, .092, .008)
      strip.holes.push(pciSlot)
    }
    add(frame, plate(strip, start, panelDepth).rotateX(Math.PI / 2), panel, 0, side < 0 ? panelDepth - outerY : outerY, 0)
    const ventCenter = side < 0 ? -.304 : 0
    const ventWidth = side < 0 ? 1.16 : 1.82
    slab(frame, dark, ventCenter, side * .922, .010, ventWidth, .012, .207)
  }
  const cap = new T.Shape()
  const endWidth = outerY - corner
  cap.moveTo(-endWidth, flatLow)
  cap.lineTo(endWidth, flatLow)
  cap.lineTo(endWidth, flatHigh)
  cap.lineTo(-endWidth, flatHigh)
  cap.closePath()
  const tail = new T.Path()
  tail.moveTo(halfLength, -endWidth)
  tail.lineTo(halfLength, endWidth)
  add(frame, rolledEnclosureWall(tail, -1, low, high, roll, thickness, true), finish)
  for (const u of [-.28, .32]) {
    const bore = new T.Path()
    bore.absarc(u, -.185, .049, 0, turn, true)
    cap.holes.push(bore)
  }
  const capBasis = new T.Matrix4().makeBasis(v(0, 1, 0), v(0, 0, 1), v(1, 0, 0))
  add(frame, plate(cap, -endWidth).applyMatrix4(capBasis), finish, halfLength - thickness)
  for (const u of [-.28, .32]) {
    // Counterbore, lead-in chamfer and the crests of the first two threads.
    const counterbore = turnedProfile([
      [.049,.001],[.044,.001],[.035,-.005],[.029,-.013],[.029,-.021],
      [.032,-.025],[.028,-.028],[.032,-.032],[.027,-.035],
    ], 40).rotateY(Math.PI / 2)
    add(frame, counterbore, panel, halfLength, u, -.185)
  }
  slab(frame, dark, halfLength - .044, .02, -.185, .008, .80, .115)

  // The six power-contact columns run across the thickness of the card.
  slab(frame, dark, .601, -.821, -.065, .574, .021, .458, .009)
  const connector = new T.Group()
  connector.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
    v(0, 0, 1), v(-.8, -.6, 0), v(.6, -.8, 0),
  ))
  connector.position.set(connectorX, connectorY, -.065)
  const housing = new T.Shape()
  roundedPath(housing, -.184, -.100, .368, .187, .009)
  // The keyed power wells have a thin shared web. The smaller signal
  // contacts sit deeper in a single oblong opening on the logo side.
  const keySides = [[1, 1, 1, 1, -1, 1], [1, 1, 1, 0, -1, 1]]
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const u = (col - 2.5) * .058, w = -.015 + row * .058
      const cavity = new T.Path()
      const k = keySides[row][col], radius = .026
      cavity.moveTo(u - radius, w + radius)
      cavity.lineTo(u + radius, w + radius)
      cavity.lineTo(u + radius, w - radius + (k > 0 ? .010 : 0))
      if (k > 0) cavity.lineTo(u + radius - .010, w - radius)
      cavity.lineTo(u - radius + (k < 0 ? .010 : 0), w - radius)
      if (k < 0) cavity.lineTo(u - radius, w - radius + .010)
      cavity.closePath()
      housing.holes.push(cavity)
      slab(connector, pin, u, w, -.043, .012, .012, .043)
      const lead = new T.CylinderGeometry(.0038, .0085, .007, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2)
      add(connector, lead, pin, u, w, -.018)
    }
  }
  const signalBay = new T.Path()
  roundedPath(signalBay, -.096, -.087, .192, .034, .003)
  housing.holes.push(signalBay)
  for (let col = 0; col < 4; col++) {
    slab(connector, pin, (col - 1.5) * .038, -.070, -.048, .006, .006, .028)
  }
  add(connector, new T.ExtrudeGeometry(housing, {
    depth: .058, bevelEnabled: true, bevelSize: .0007, bevelThickness: .0011, bevelSegments: 1, curveSegments: 4,
  }), socket, 0, 0, -.058)
  const lock = new T.Shape([
    [.086,-.063],[.110,-.063],[.110,-.045],[.105,-.044],[.088,-.013],[.086,-.013],
  ].map(([y, z]) => new T.Vector2(y, z)))
  const lockBasis = new T.Matrix4().makeBasis(v(0,1,0), v(0,0,1), v(1,0,0))
  add(connector, new T.ExtrudeGeometry(lock, { depth: .083, bevelEnabled: false })
    .applyMatrix4(lockBasis), socket, -.0415)
  slab(connector, dark, 0, 0, -.073, .367, .200, .014)
  batch(connector)
  frame.add(connector)
}

export function createDevice() {
  const root = new T.Group()
  root.name = 'RTX_5070_FE'
  const groups = Object.fromEntries(parts.map((key) => [key, new T.Group()])) as Record<Part, T.Group>
  for (const key of parts) {
    groups[key].name = key
    root.add(groups[key])
  }
  const { frame, back, fans, cooler, board, die } = groups
  const uniforms = createThermalUniforms()
  const materialList: Metal[] = []
  const shells: Metal[] = []
  const textures: T.Texture[] = []
  const brush = machiningMaps()
  textures.push(brush.normal, brush.roughness)
  function metal(color: string, metalness: number, roughness: number, shell = false, cavity?: 'fin' | 'impeller') {
    const m = new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
    materialList.push(m)
    if (shell) shells.push(m)
    return finishSurface(m, uniforms, shell, cavity)
  }
  function brushedMetal(color: string, roughness: number, anisotropy: number, slope: number) {
    const m = new T.MeshPhysicalMaterial({
      color, roughness, metalness: 0.94, anisotropy, side: T.DoubleSide,
      normalMap: brush.normal, roughnessMap: brush.roughness,
    })
    m.normalScale.setScalar(slope)
    materialList.push(m)
    shells.push(m)
    return finishSurface(m, uniforms, true)
  }
  brush.normal.repeat.setScalar(3.4)
  brush.roughness.repeat.setScalar(3.4)
  const frameMetal = brushedMetal('#565659', 0.47, 0.33, 0.064)
  const faceMetal = brushedMetal('#626165', 0.47, 0.36, 0.064)
  // The graphite infill is fine-grained anodized metal on both sides of the
  // waist. Its two panels take different highlights from the curved surfaces.
  const bead = machiningMaps(.10)
  textures.push(bead.normal, bead.roughness)
  bead.normal.repeat.setScalar(4.2)
  bead.roughness.repeat.setScalar(4.2)
  const graphiteInsert = brushedMetal('#404043', .57, .12, .21)
  graphiteInsert.normalMap = bead.normal
  graphiteInsert.roughnessMap = bead.roughness
  const cut = metal('#828184', 0.93, 0.32, true)
  const gunmetal = metal('#424746', 0.90, 0.33, true)
  const black = metal('#171a19', 0.46, 0.45, true)
  const darkEdge = metal('#2b2e2b', 0.69, 0.29, true)
  const finsMetal = metal('#45484a', 0.95, 0.43, true, 'fin')
  finsMetal.vertexColors = true
  finsMetal.userData.xrayDensity = 0.022
  const finBed = metal('#0e0e0f', 0.97, 0.85, true)
  finBed.userData.xrayDensity = 0.055
  const blade = metal('#212225', .065, .52, true, 'impeller')
  blade.vertexColors = true
  blade.normalMap = bladeGrain()
  blade.normalScale.setScalar(.18)
  textures.push(blade.normalMap)
  const rotorBand = metal('#202125', .16, .47, true)
  const intakeFins = metal('#2a2b2e', .83, .60, true, 'fin')
  intakeFins.vertexColors = true
  const hub = brushedMetal('#43464b', .32, .90, .40)
  hub.roughnessMap = null
  hub.normalMap = turningMarks()
  textures.push(hub.normalMap)
  const backFinish = brushedMetal('#39393b', 0.56, 0.22, 0.048)
  backFinish.normalMap = bead.normal
  backFinish.roughnessMap = bead.roughness
  const heatPipeFinish = metal('#393633', 0.89, 0.47)
  const pcb = metal('#192824', 0.36, 0.46)
  const circuit = metal('#60604a', 0.73, 0.42)
  const silicon = metal('#79888a', 0.9, 0.24)
  const chip = metal('#202626', 0.41, 0.42)
  const gold = metal('#c3a05c', 0.85, 0.32)
  const edgeGold = metal('#c5b38e', 0.77, 0.42)
  const coreLight = metal('#6e8e43', 0.52, 0.26)
  const glows: T.Object3D[] = []
  const label = (
    parent: T.Group,
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    direction: 'front' | 'side' | 'back' = 'front',
    emissive = false,
    weight = 900,
  ) => {
    const map = lettering(text, weight)
    textures.push(map)
    const m = metal('#ddddda', 0.25, 0.5, parent === frame || parent === back)
    m.map = map
    m.alphaTest = 0.2
    m.alphaToCoverage = true
    if (emissive) {
      m.emissive.set('#ffffff')
      m.emissiveIntensity = 0.43
    }
    const mesh = add(parent, new T.PlaneGeometry(w, h), m, x, y, z)
    if (direction === 'side') mesh.rotation.x = Math.PI / 2
    if (direction === 'back') mesh.rotation.y = Math.PI
    return mesh
  }

  frontHousing(frame, faceMetal, cut, darkEdge)
  for (const side of [-1, 1]) {
    // The graphite inserts sit below the brushed metal lip. Their rounded tips
    // leave a narrow bridge just visible where the four diagonals meet.
    faceInsert(frame, side, graphiteInsert, .222, .289)
    add(frame, new T.ShapeGeometry(insertOutline(side)), darkEdge, 0, 0, .217)
    for (let i = 0; i < 75; i++) {
      const x = 0.085 + i * 0.0324
      const corner = Math.max(0, x - 2.236)
      const outerLimit = 0.722 + Math.sqrt(Math.max(0, 0.256 ** 2 - corner ** 2))
      const halfHeight = Math.min(outerLimit, x * 0.952 + 0.030)
      // The open stack still transmits along the channels, but its depth
      // masks the far rotor when viewed square-on from this face.
      add(cooler, foldedFin(halfHeight, side > 0), finsMetal, side * x, 0, 0.015)
    }
  }
  // This inner return closes the fin-face housing when the frame lifts clear.
  // It sits inside the cast sidewall, including along its rounded corners.
  add(frame, frameRing(4.970, 1.994, 0.275, 0.044, 0.075, 0.008), darkEdge, .050, 0, .133)
  const plenum = new T.Shape()
  roundedPath(plenum, -2.503, -0.987, 5.006, 1.974, 0.254)
  // Only the tail impeller has a straight passage through the fin stack.
  const throughFlow = new T.Path()
  throughFlow.absarc(1.505, 0, 0.912, 0, turn, true)
  plenum.holes.push(throughFlow)
  // This plate clears the assembled PCB (z=.222) beneath the closed bank.
  // The punched through-flow passage stays open under the tail impeller.
  add(cooler, machined(plenum, 0.012, 0.002), finBed, 0, 0, .216)
  // Seen through the fan nearest the bracket, these channels run lengthwise
  // into the I/O exhaust. Give their sheltered sides the same cavity response
  // as the through-flow fins. Only the narrow edges catch the studio key.
  const channel = new T.BoxGeometry(1, .009, .218)
  const normals = channel.getAttribute('normal'), vertices = channel.getAttribute('position')
  const cavityColors = []
  for (let i = 0; i < normals.count; i++) {
    const factor = normals.getZ(i) < -.5 ? .135 : vertices.getZ(i) < 0 ? .075 : .025
    cavityColors.push(factor, factor, factor)
  }
  channel.setAttribute('color', new T.Float32BufferAttribute(cavityColors, 3))
  for (let row = -25; row <= 25; row++) {
    const y = row * 0.036
    const edge = Math.sqrt(Math.max(0, 0.93 ** 2 - y ** 2))
    const end = -1.505 + edge
    const rib = add(cooler, channel, intakeFins, (-2.47 + end) / 2, y, -.150)
    rib.scale.x = end + 2.47
    rib.rotation.x = .045
  }
  // The closed bank meets a cold plate above the PCB. Between the fins we
  // see this occluded bed; the separate tail window stays open to daylight.
  const coldPlate = new T.BoxGeometry(1.91, 1.86, .026)
  const plateColor = new Float32Array(coldPlate.getAttribute('position').count * 3).fill(.05)
  coldPlate.setAttribute('color', new T.Float32BufferAttribute(plateColor, 3))
  add(cooler, coldPlate, intakeFins, -1.51, 0, -.030)
  const railFinish = brushedMetal('#434447', .48, .24, .040)
  const socketFinish = metal('#303136', .08, .49, true)
  enclosureEdges(frame, railFinish, black, socketFinish, finBed, edgeGold)
  const nameplate = label(frame, 'GEFORCE RTX', 1.78, -1.050, -.065, .998, .160, 'side', false, 700)
  const markingInk = nameplate.material as Metal
  markingInk.color.set('#a6a7a8')
  const engraving = label(frame, 'RTX 5070', -0.50, -0.646, 0.289, 0.47, 0.083, 'front', false, 500)
  engraving.rotation.z = 0.746
  conformEngraving(engraving, (x, y) => .0016 + insertRelief(x, y))
  const engravingInk = engraving.material as Metal
  engravingInk.color.set('#a09c99')
  engravingInk.metalness = 0.82
  engravingInk.roughness = 0.54

  const rotors: T.Group[] = []
  for (const sign of [-1, 1]) {
    const x = sign * 1.505
    torus(fans, black, x, 0, -.384, .945, .003, 90)
    for (let j = 0; j < 3; j++) {
      const angle = (j * turn) / 3
      const strut = slab(fans, black, x + Math.cos(angle) * .59, Math.sin(angle) * .59, -.289, .72, .030, .026, .007)
      strut.rotation.z = angle
    }
    const rotor = new T.Group()
    rotor.name = sign < 0 ? 'Fan_Left' : 'Fan_Right'
    rotor.position.set(x, 0, -.300)
    rotor.rotation.x = Math.PI
    for (let j = 0; j < 7; j++) {
      const vane = add(rotor, axialBlade(), blade)
      vane.rotation.z = (j * turn) / 7 + (sign < 0 ? .10 : .18)
    }
    // A molded rotating band connects all seven blade tips, with a narrow
    // dark clearance to the fixed cheek. The metal cap sits inside its collar.
    add(rotor, turnedProfile([[.916,.008],[.925,.008],[.929,.010],[.931,.014],
      [.931,.091],[.930,.096],[.927,.099],[.923,.100],[.919,.099],[.917,.096],
      [.916,.092],[.916,.008]], 128), rotorBand)
    add(rotor, turnedProfile([[.291,.015],[.337,.015],[.337,.090],[.333,.103],
      [.330,.106],[.326,.108],[.319,.109],[.312,.108],[.305,.106],[.300,.102],
      [.298,.099],[.298,.094],[.291,.094]], 112), rotorBand)
    add(rotor, turnedHub(), hub)
    batch(rotor)
    fans.add(rotor)
    rotors.push(rotor)
  }

  fanHousing(back, frameMetal, cut, darkEdge, backFinish)
  const rearMark = label(back, 'RTX 5070', -.822, .755, -.420, .334, .058, 'back', false, 500)
  rearMark.rotation.set(Math.PI, 0, .751)
  conformEngraving(rearMark, (x, y) => -frameRelief(x, -y))
  const etched = rearMark.material as Metal
  etched.color.set('#28282a')
  etched.metalness = .26
  etched.roughness = .68
  for (const sign of [-1, 1])
    for (let j = 0; j < 3; j++) {
      const y = (j - 0.92) * 0.18
      pipe(
        cooler,
        heatPipeFinish,
        [
          v(-2.27, y + sign * 0.6, .004),
          v(-1.82, y + sign * 0.72, .002),
          v(-0.46, y + sign * 0.46, -.058),
          v(0.5, y + sign * 0.44, -.049),
          v(1.67, y + sign * 0.78, .042),
          v(2.3, y + sign * 0.57, .036),
        ],
        0.033,
      )
    }

  // Short irregular controller PCB, individual GDDR7 packages and soldered passives.
  const pcbOutline = new T.Shape()
  pcbOutline.moveTo(-2.43, -.89)
  pcbOutline.lineTo(-2.36, -.958)
  pcbOutline.lineTo(1.04, -.958)
  pcbOutline.lineTo(1.04, -.78)
  pcbOutline.quadraticCurveTo(.71, -.52, .69, -.34)
  pcbOutline.lineTo(.69, .37)
  pcbOutline.quadraticCurveTo(.72, .58, .97, .76)
  pcbOutline.lineTo(.97, .952)
  pcbOutline.lineTo(-2.36, .952)
  pcbOutline.lineTo(-2.43, .88)
  pcbOutline.closePath()
  add(board, machined(pcbOutline, .046, .003), pcb, 0, 0, -.307)
  // Keyed edge fingers project above the frame, with a small black retaining
  // hook beyond the gold contacts. The notch cuts through the substrate itself.
  const tab = new T.Shape(tabOutline(bevelStart).map(([x, y]) => new T.Vector2(x, y)))
  const bottom = -.305, top = -.267
  add(board, new T.ExtrudeGeometry(tab, { depth: top - bottom, bevelEnabled: false }), chip, 0, 0, bottom)
  // Sweep the exposed laminate bevel across each bank, leaving the key open.
  const leadIn = new T.Shape([
    new T.Vector2(-bottom, bevelStart), new T.Vector2(-top, bevelStart),
    new T.Vector2(-top + .008, insertionEdge), new T.Vector2(-bottom - .008, insertionEdge),
  ])
  for (const [x0, x1] of edgeBanks) {
    const edge = new T.ExtrudeGeometry(leadIn, { depth: x1 - x0, bevelEnabled: false })
    add(board, edge.rotateY(Math.PI / 2), pcb, x0)
  }
  // Gold is plated onto each face. The edge between them stays dielectric.
  const pads: T.Shape[] = []
  for (const bank of edgeContacts) {
    for (let i = 0; i < bank.count; i++) {
      const x = bank.first + i * contactPitch, half = contactWidth / 2
      const pad = new T.Shape()
      pad.moveTo(x - half, contactRoot)
      pad.lineTo(x + half, contactRoot)
      pad.lineTo(x + half, contactEnd - .003)
      pad.lineTo(x + half - .002, contactEnd)
      pad.lineTo(x - half + .002, contactEnd)
      pad.lineTo(x - half, contactEnd - .003)
      pad.closePath()
      pads.push(pad)
    }
  }
  const plating = new T.ShapeGeometry(pads)
  add(board, plating, edgeGold, 0, 0, top + .0007)
  add(board, plating.clone(), edgeGold, 0, 0, bottom - .0007)
  const memories: Metal[] = []
  for (const [x, y] of [
    [-0.68, 0.37],
    [-0.68, -0.19],
    [-0.31, 0.7],
    [0.18, 0.7],
    [0.51, 0.34],
    [0.51, -0.22],
  ]) {
    const packageMat = metal('#59723e', 0.47, 0.43)
    packageMat.emissive.set('#76b900')
    packageMat.emissiveIntensity = 0
    slab(board, chip, x, y, -0.209, 0.315, 0.236, 0.074, 0.015)
    for (const sx of [-1, 1]) slab(board, packageMat, x + sx * 0.151, y, -0.17, 0.009, 0.225, 0.007)
    for (const sy of [-1, 1]) slab(board, packageMat, x, y + sy * 0.112, -0.17, 0.302, 0.009, 0.007)
    // The board turns over on disassembly. Keep the package print legible
    // when this side is presented to the inspection camera.
    label(board, 'GDDR7', x, y, -0.167, 0.17, 0.049).scale.y = -1
    memories.push(packageMat)
  }
  for (let i = 0; i < 62; i++) {
    const a = i * 2.399963
    const x = -0.36 + Math.cos(a) * (0.87 + (i % 9) * 0.098)
    const y = Math.sin(a) * (0.5 + (i % 7) * 0.064)
    if (x > .64 || Math.abs(y) > .91) continue
    slab(board, i % 3 === 0 ? gold : circuit, x, y, -0.231, 0.045 + (i % 3) * 0.018, 0.033, 0.025)
  }
  for (let i = 0; i < 23; i++) {
    const y = -0.79 + i * 0.07
    slab(board, circuit, -1.46, y, -0.251, 0.52, 0.009, 0.007)
  }
  for (let i = 0; i < 7; i++)
    slab(board, chip, -1.92 + 0.13 * (i % 2), -0.7 + i * 0.22, -0.197, 0.2, 0.13, 0.098, 0.012)
  slab(die, gunmetal, 0, 0, -0.203, 1.02, 0.84, 0.102, 0.042)
  slab(die, coreLight, 0, 0, -0.139, 0.81, 0.69, 0.058, 0.016)
  slab(die, silicon, 0, 0, -0.094, 0.55, 0.5, 0.037, 0.008)
  for (let i = 0; i < 19; i++)
    slab(die, i % 3 === 0 ? gold : circuit, -0.25 + i * 0.028, 0.004, -0.073, 0.005, 0.445, 0.003)
  for (let i = 0; i < 6; i++) slab(die, circuit, 0.01, -0.2 + i * 0.078, -0.071, 0.51, 0.005, 0.003)

  connectorBracket(back, railFinish, darkEdge, black, chip, edgeGold)
  for (const key of parts) batch(groups[key])

  const blueprint = new T.MeshBasicMaterial({
    color: '#bad8eb',
    wireframe: true,
    transparent: true,
    opacity: 0.55,
  })
  const savedMaterials = new Map<T.Mesh, T.Material | T.Material[]>()
  root.traverse((obj) => {
    if (obj instanceof T.Mesh) savedMaterials.set(obj, obj.material)
  })
  let previousPreset: StudioPreset | undefined
  let shellOpacityEnabled = false
  function style(preset: StudioPreset, xray: number) {
    uniforms.uXRay.value = xray
    const transparent = xray > 0.001
    if (transparent !== shellOpacityEnabled) {
      for (const mat of shells) {
        mat.transparent = transparent
        mat.depthWrite = !transparent
        mat.needsUpdate = true
      }
      shellOpacityEnabled = transparent
    }
    if (preset === previousPreset) return
    if (preset === 'blueprint' || previousPreset === 'blueprint')
      for (const [mesh, mat] of savedMaterials) mesh.material = preset === 'blueprint' ? blueprint : mat
    previousPreset = preset
  }
  function pose(p: number) {
    const smooth = (a: number, b: number) => T.MathUtils.smootherstep(p, a, b)
    const assemble = 1 - smooth(0.82, 1)
    const shell = smooth(0, 0.18) * assemble,
      fan = smooth(0.13, 0.37) * assemble
    const sink = smooth(0.23, 0.5) * assemble,
      pc = smooth(0.37, 0.59) * assemble,
      core = smooth(0.59, 0.8) * assemble
    frame.position.set(0.64 * pc, 0.14 * shell, 1.85 * shell)
    back.position.set(0, -0.04 * shell, -1.83 * shell)
    fans.position.set(0.49 * pc, -0.10 * pc, -1.0 * fan)
    cooler.position.set(0.52 * pc, 0.23 * pc, 0.68 * sink)
    // In the assembled card the PCIe fingers sit on the fin-face side of
    // the thickness. Turn the board and its package together for inspection.
    board.position.set(-0.12 * pc, 0, assembledPCBOffsetZ - 0.195 * pc)
    board.scale.y = die.scale.y = -1
    board.rotation.x = die.rotation.x = T.MathUtils.lerp(Math.PI, 0.48, pc)
    die.position.copy(board.position)
    die.position.x += 0.22 * core
    die.position.z += 0.54 * core
    for (let i = 0; i < memories.length; i++)
      memories[i].emissiveIntensity = clamp((p - 0.375 - i * 0.022) * 26, 0, 1) * assemble * 0.95
    return core
  }
  const seen = new Set<T.BufferGeometry>()
  function dispose() {
    root.traverse((obj) => {
      if (obj instanceof T.Mesh && !seen.has(obj.geometry)) {
        seen.add(obj.geometry)
        obj.geometry.dispose()
      }
    })
    for (const m of materialList) m.dispose()
    for (const texture of textures) texture.dispose()
    blueprint.dispose()
  }
  return { root, groups, rotors, uniforms, glows, style, pose, dispose }
}
