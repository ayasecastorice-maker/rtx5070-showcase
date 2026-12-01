import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, SelectiveBloom } from '@react-three/postprocessing'
import * as T from 'three'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js'
import { useShowcase, type Quality } from '../state'
import { assembledPCBOffsetZ, createDevice } from './GPUModel'
import { viewAngles } from './viewAngles'
import { getAssets } from './AssetAdapter'
import { loadAssetModel, disposeAssetModel, prepareAssetFinishes } from './ModelLoader'
import { flowFragment, flowStep, flowVertex, type SceneMode, type StudioPreset } from './shaders'
import type { Leaders, WebGLProps } from './Stage'

RectAreaLightUniformsLib.init()

function ReducedMotionFrames({ mode, enabled }: { mode: SceneMode; enabled: boolean }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (!enabled) return
    invalidate()
    return useShowcase.subscribe((state, old) => {
      if (
        (mode === 'explode' && state.explodeProgress !== old.explodeProgress) ||
        (mode === 'thermal' && (state.thermal !== old.thermal || state.load !== old.load)) ||
        state.quality !== old.quality
      )
        invalidate()
    })
  }, [mode, enabled, invalidate])
  return null
}

function Softboxes({ preset }: { preset: StudioPreset }) {
  const { gl, scene } = useThree()
  useLayoutEffect(() => {
    const rig = new T.Scene()
    rig.background = new T.Color(0.11, 0.12, 0.135)
    const panel = new T.PlaneGeometry(1, 1)
    const materials: T.MeshBasicMaterial[] = []
    function card(x: number, y: number, z: number, w: number, h: number, roll: number, radiance: T.Color) {
      const material = new T.MeshBasicMaterial({ color: radiance, toneMapped: false })
      materials.push(material)
      const mesh = new T.Mesh(panel, material)
      mesh.position.set(x, y, z)
      mesh.lookAt(0, 0, 0)
      mesh.rotateZ(roll)
      mesh.scale.set(w, h, 1)
      rig.add(mesh)
    }
    // The gaps between the scrims reflect as dark bands next to the polished cuts.
    card(0, 4, 6, 9.2, 5.0, -0.18, new T.Color(1.65, 1.68, 1.72))
    card(-5, 1, 2.4, 1.55, 7.4, -0.28, new T.Color(7.2, 7.0, 6.7))
    card(4.8, -1.4, 2.1, 0.68, 6.0, 0.20, new T.Color(6.4, 7.1, 8.0))
    card(0.6, -4.2, 0.4, 6.6, 0.7, 0.05, new T.Color(2.8, 3.0, 3.25))
    card(-1.0, 3.6, -4.7, 6.8, 3.0, -0.28, new T.Color(3.5, 3.6, 3.8))
    card(3.7, -1.7, -3.8, 1.1, 5.6, 0.32, new T.Color(2.9, 3.0, 3.15))
    const pmrem = new T.PMREMGenerator(gl)
    const target = pmrem.fromScene(rig, 0.012)
    scene.environment = target.texture
    panel.dispose()
    materials.forEach((material) => material.dispose())
    pmrem.dispose()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])
  useLayoutEffect(() => {
    scene.environmentIntensity = preset === 'titanium' ? 1.30 : 0.94
  }, [scene, preset])
  return null
}

function ContextMonitor({ onFailure }: { onFailure: () => void }) {
  const element = useThree((s) => s.gl.domElement)
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault()
      if (element.isConnected) onFailure()
    }
    element.addEventListener('webglcontextlost', lost)
    return () => element.removeEventListener('webglcontextlost', lost)
  }, [element, onFailure])
  return null
}

function Airflow({ quality, points }: { quality: Quality; points: RefObject<T.Points | null> }) {
  const gl = useThree((s) => s.gl)
  const system = useMemo(() => {
    const count = quality === 'Ultra' ? 20000 : quality === 'Balanced' ? 6000 : 650
    const side = Math.ceil(Math.sqrt(count))
    const initial = new Float32Array(side * side * 4),
      uv = new Float32Array(count * 2)
    let seed = 5801
    for (let i = 0; i < side * side; i++) {
      for (let j = 0; j < 4; j++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        initial[i * 4 + j] = seed / 4294967296
      }
      if (i < count) {
        uv[i * 2] = ((i % side) + 0.5) / side
        uv[i * 2 + 1] = (Math.floor(i / side) + 0.5) / side
      }
    }
    let compute: GPUComputationRenderer | undefined
    let variable: ReturnType<GPUComputationRenderer['addVariable']> | undefined
    if (quality !== 'Lite' && gl.extensions.has('EXT_color_buffer_float')) {
      compute = new GPUComputationRenderer(side, side, gl)
      const texture = compute.createTexture()
      ;(texture.image.data as Float32Array).set(initial)
      variable = compute.addVariable('textureFlow', flowStep, texture)
      compute.setVariableDependencies(variable, [variable])
      variable.material.uniforms.uStep = { value: 0 }
      variable.material.uniforms.uLoad = { value: 0.6 }
      if (compute.init()) {
        compute.dispose()
        compute = undefined
        variable = undefined
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3))
    geometry.setAttribute('lookup', new T.BufferAttribute(uv, 2))
    geometry.setAttribute('initial', new T.BufferAttribute(initial.subarray(0, count * 4), 4))
    const material = new T.ShaderMaterial({
      uniforms: {
        uFlow: { value: null },
        uHasTexture: { value: compute ? 1 : 0 },
        uTime: { value: 0 },
        uLoad: { value: 0.6 },
        uPixelRatio: { value: 1 },
      },
      vertexShader: flowVertex,
      fragmentShader: flowFragment,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    })
    return { geometry, material, compute, variable }
  }, [quality, gl])
  useEffect(
    () => () => {
      system.compute?.dispose()
      system.geometry.dispose()
      system.material.dispose()
    },
    [system],
  )
  useFrame((_, dt) => {
    const { load, reducedMotion } = useShowcase.getState()
    const { compute, variable, material } = system
    const step = reducedMotion ? 0 : Math.min(0.065, dt)
    material.uniforms.uTime.value += step
    material.uniforms.uLoad.value = load / 100
    material.uniforms.uPixelRatio.value = gl.getPixelRatio()
    if (compute && variable) {
      variable.material.uniforms.uStep.value = step
      variable.material.uniforms.uLoad.value = load / 100
      compute.compute()
      material.uniforms.uFlow.value = compute.getCurrentRenderTarget(variable).texture
    }
  })
  return (
    <points
      ref={points}
      geometry={system.geometry}
      material={system.material}
      frustumCulled={false}
      dispose={null}
    />
  )
}

const layerPins = [
  { part: 'frame', point: [2.21, 1.00, 0.318], label: '242 × 112 mm' },
  { part: 'fans', point: [1.505, 0, -.4085], label: '250 W TGP' },
  { part: 'board', point: [-0.68, 0.37, -0.167], label: '12 GB GDDR7' },
  { part: 'die', point: [0, 0, -0.071], label: '263 mm²' },
  { part: 'frame', point: [0, 0, .327], label: 'GB205' },
] as const

function DeviceScene({
  mode,
  preset,
  quality,
  leaders,
  ready,
  hover,
}: {
  mode: SceneMode
  preset: StudioPreset
  quality: Quality
  leaders: RefObject<Leaders>
  ready: () => void
  hover: RefObject<{ x: number; y: number }>
}) {
  const device = useMemo(createDevice, [])
  const envelopes = useMemo(
    () =>
      Object.values(device.groups).map((part) => {
        const bounds = new T.Box3().setFromObject(part),
          corners: T.Vector3[] = []
        for (const x of [bounds.min.x, bounds.max.x])
          for (const y of [bounds.min.y, bounds.max.y])
            for (const z of [bounds.min.z, bounds.max.z]) corners.push(new T.Vector3(x, y, z))
        return { part, corners }
      }),
    [device],
  )
  const { camera, size, viewport, invalidate } = useThree()
  const pivot = useRef<T.Group>(null)
  const lightA = useRef<T.DirectionalLight>(null),
    lightB = useRef<T.DirectionalLight>(null),
    air = useRef<T.Points>(null)
  const lights = useMemo(() => [lightA, lightB], [])
  const [external, setExternal] = useState<T.Group | null>(null)
  const replacement = useMemo(() => {
    if (!external) return null
    const box = new T.Box3().setFromObject(external),
      size = box.getSize(new T.Vector3())
    if (size.x < 1e-5) return null
    const center = box.getCenter(new T.Vector3()),
      normalized = new T.Group()
    external.position.sub(center)
    normalized.add(external)
    normalized.scale.setScalar(5.15 / size.x)
    const entries = [
      ['Frame_Outer', 'frame'],
      ['Backplate', 'back'],
      ['Heatsink_Fins', 'cooler'],
      ['Fan_Left', 'fans'],
      ['Fan_Right', 'fans'],
      ['PCB_Core', 'board'],
      ['GB205', 'die'],
    ] as const
    const nodes = entries.flatMap(([name, part]) => {
      const n = external.getObjectByName(name)
      return n
        ? [
            {
              node: n,
              part,
              pos: n.position.clone(),
              quaternion: n.quaternion.clone(),
              fan: name.startsWith('Fan'),
            },
          ]
        : []
    })
    return {
      normalized,
      nodes,
      factor: size.x / 5.15,
      finishes: prepareAssetFinishes(external, device.uniforms),
    }
  }, [external, device])
  useEffect(() => {
    const source = getAssets().model
    if (!source) return
    const ctrl = new AbortController()
    loadAssetModel(source, ctrl.signal)
      .then((m) => {
        if (ctrl.signal.aborted) disposeAssetModel(m)
        else setExternal(m)
      })
      .catch(() => {
        /* The procedural assembly stays available if an optional asset fails. */
      })
    return () => ctrl.abort()
  }, [])
  useEffect(
    () => () => {
      replacement?.finishes.dispose()
      if (external) disposeAssetModel(external)
    },
    [external, replacement],
  )
  useLayoutEffect(() => {
    invalidate()
  }, [preset, replacement, invalidate])
  useEffect(() => () => device.dispose(), [device])
  const anchor = useMemo(() => new T.Vector3(), [])
  const memory = useRef({ first: true, scan: -4.2, rotation: 0, tiltX: 0, tiltY: 0 })
  useFrame((_, delta) => {
    const group = pivot.current
    if (!group) return
    const state = useShowcase.getState()
    const dt = Math.min(0.07, delta)
    const p = mode === 'explode' ? state.explodeProgress : 0
    const hero = mode === 'hero' && !state.reducedMotion ? state.heroProgress : 0
    const spread = mode === 'explode' ? Math.min(1, p / 0.35, (1 - p) / 0.18) : 0
    const core = device.pose(p)
    const trace =
      mode === 'explode'
        ? T.MathUtils.smootherstep(p, 0.38, 0.48) * (1 - T.MathUtils.smootherstep(p, 0.82, 0.95))
        : 0
    const xray = preset === 'xray' ? 1 : Math.max(trace * 0.95, core * 0.97)
    device.style(preset, xray)
    replacement?.finishes.style(preset, xray)
    const ir = mode === 'thermal' && state.thermal
    const goal = ir ? 4.2 : -4.2
    const scanStep = (dt * 8.4) / 0.85
    memory.current.scan = state.reducedMotion
      ? goal
      : memory.current.scan + T.MathUtils.clamp(goal - memory.current.scan, -scanStep, scanStep)
    device.uniforms.uScan.value = memory.current.scan
    device.uniforms.uLoad.value = state.load / 100
    if (!state.reducedMotion && !(mode === 'studio' && quality === 'Lite'))
      memory.current.rotation += dt * (mode === 'thermal' ? 0.8 + state.load * 0.047 : 0.32 + hero * 1.9)
    device.rotors[0].rotation.z = memory.current.rotation
    device.rotors[1].rotation.z = memory.current.rotation * 0.94 + 0.12
    if (replacement) {
      for (const node of replacement.nodes) {
        node.node.position
          .copy(node.pos)
          .addScaledVector(device.groups[node.part].position, replacement.factor)
        // Imported meshes already include their assembled PCB depth.
        if (node.part === 'board' || node.part === 'die') node.node.position.z -= assembledPCBOffsetZ * replacement.factor
        node.node.quaternion.copy(node.quaternion)
        if (node.fan) node.node.rotateZ(memory.current.rotation)
      }
    }
    const [pitch, yaw, roll] = viewAngles(mode, hero, spread)
    group.rotation.set(pitch, yaw, roll, 'ZXY')
    if (mode === 'hero' && !state.reducedMotion) {
      const weight = 1 - Math.exp(-dt * 7)
      memory.current.tiltX += (hover.current.y * 0.08 - memory.current.tiltX) * weight
      memory.current.tiltY += (hover.current.x * 0.12 - memory.current.tiltY) * weight
      group.rotation.x += memory.current.tiltX
      group.rotation.y += memory.current.tiltY
    }
    // Fit each moving assembly against both perspective frustum axes. The reference
    // distance stays fixed so a user's studio zoom orbits independently of this fit.
    const aspect = size.width / Math.max(1, size.height),
      f = 1 / Math.tan(T.MathUtils.degToRad(23 / 2))
    const safeX = mode === 'thermal' ? 0.76 : 0.89,
      safeY = mode === 'thermal' ? 0.62 : mode === 'hero' ? 0.88 : 0.86
    let scale = Infinity
    for (const { part, corners } of envelopes) {
      for (const corner of corners) {
        anchor
          .copy(corner)
          .multiply(part.scale)
          .applyQuaternion(part.quaternion)
          .add(part.position)
          .applyQuaternion(group.quaternion)
        const factor =
          Math.max((f * Math.abs(anchor.x)) / (aspect * safeX), (f * Math.abs(anchor.y)) / safeY) + anchor.z
        if (factor > 0) scale = Math.min(scale, 11.2 / factor)
      }
    }
    if (mode === 'hero') scale *= 0.98 + 0.02 * hero
    group.scale.setScalar(scale)
    group.updateWorldMatrix(true, false)
    device.uniforms.uLocalFromWorld.value.copy(group.matrixWorld).invert()
    if (mode === 'explode' && leaders.current.line && leaders.current.dot && leaders.current.text) {
      const idx = p < 0.18 ? 0 : p < 0.38 ? 1 : p < 0.6 ? 2 : p < 0.82 ? 3 : 4
      const pin = layerPins[idx]
      anchor.fromArray(pin.point)
      device.groups[pin.part].localToWorld(anchor).project(camera)
      const x = (anchor.x + 1) * 0.5 * size.width,
        y = (-anchor.y + 1) * 0.5 * size.height
      const dir = x > size.width * 0.54 ? -1 : 1
      const ex = T.MathUtils.clamp(x + dir * (size.width < 490 ? 72 : 104), 64, size.width - 64),
        ey = T.MathUtils.clamp(y - 34, 24, size.height - 16)
      leaders.current.line.setAttribute('d', `M${x},${y} L${x + dir * 26},${ey} H${ex}`)
      leaders.current.dot.setAttribute('cx', String(x))
      leaders.current.dot.setAttribute('cy', String(y))
      leaders.current.text.setAttribute('x', String(ex))
      leaders.current.text.setAttribute('y', String(ey - 6))
      leaders.current.text.setAttribute('text-anchor', dir > 0 ? 'end' : 'start')
      leaders.current.text.textContent = pin.label
    }
    if (memory.current.first && viewport.width) {
      memory.current.first = false
      ready()
    }
  })
  return (
    <>
      <Softboxes preset={preset} />
      <rectAreaLight
        position={[-1.9, 1.35, 3.4]}
        rotation={[-0.27, -0.14, 0.42]}
        width={2.65}
        height={4.2}
        color="#fffcf6"
        intensity={preset === 'titanium' ? 3.0 : 1.95}
      />
      <rectAreaLight
        position={[4.25, 2.8, 1.35]}
        rotation={[-0.48, 1.2, 0.32]}
        width={1.05}
        height={3.5}
        color="#ebf1fa"
        intensity={preset === 'titanium' ? 4.6 : 3.8}
      />
      <directionalLight
        ref={lightA}
        position={[-3, 6, 7]}
        color="#fffdf5"
        intensity={preset === 'titanium' ? 2.1 : 1.25}
      />
      <directionalLight ref={lightB} position={[4, -2, 4]} color="#dce4ec" intensity={0.64} />
      <directionalLight position={[-1, -3, -5]} color="#e0e6ee" intensity={0.8} />
      <hemisphereLight color="#e3e5ea" groundColor="#292a29" intensity={0.30} />
      <group ref={pivot}>
        <primitive object={replacement?.normalized ?? device.root} />
        {mode === 'thermal' && <Airflow quality={quality} points={air} />}
      </group>
      {mode === 'studio' && (
        <OrbitControls
          enablePan={false}
          enableDamping
          dampingFactor={0.12}
          rotateSpeed={0.65}
          minDistance={5.5}
          maxDistance={16.5}
          makeDefault
        />
      )}
      {quality === 'Ultra' && (mode === 'studio' || mode === 'thermal') && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <SelectiveBloom
            lights={lights}
            selection={(replacement?.finishes.glows ?? device.glows).concat(air.current ? [air.current] : [])}
            luminanceThreshold={0.9}
            luminanceSmoothing={0.1}
            intensity={0.48}
            mipmapBlur
          />
        </EffectComposer>
      )}
    </>
  )
}

export default function WebGLStage({
  mode,
  preset,
  quality,
  visible,
  ready,
  leaders,
  reducedMotion,
  onReady,
  onFailure,
  hover,
}: WebGLProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 11.2], fov: 23, near: 0.07, far: 70 }}
      dpr={[1, quality === 'Ultra' ? 2 : quality === 'Balanced' ? 1.5 : 1]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      frameloop={visible && !reducedMotion && !(mode === 'studio' && quality === 'Lite') ? 'always' : 'demand'}
      style={{
        position: 'absolute',
        inset: 0,
        opacity: ready ? 1 : 0,
        transition: 'opacity .25s ease',
        touchAction: mode === 'studio' ? 'none' : undefined,
      }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = T.ACESFilmicToneMapping
        gl.toneMappingExposure = 0.98
      }}
    >
      <ReducedMotionFrames mode={mode} enabled={visible && reducedMotion} />
      <ContextMonitor onFailure={onFailure} />
      <DeviceScene
        mode={mode}
        preset={preset}
        quality={quality}
        leaders={leaders}
        ready={onReady}
        hover={hover}
      />
    </Canvas>
  )
}
