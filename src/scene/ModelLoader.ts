import {
  Color,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Texture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { AssetAdapter } from './AssetAdapter'
import { finishSurface, type createThermalUniforms, type StudioPreset } from './shaders'

/** A replacement model may expose the documented node names for articulated playback. */
export async function loadAssetModel(source: NonNullable<AssetAdapter['model']>, signal: AbortSignal) {
  const loader = new GLTFLoader()
  source.configureLoader?.(loader)
  const response = await fetch(source.url, { signal })
  if (!response.ok) throw new Error(`Model request failed (${response.status})`)
  const location = new URL(source.url, document.baseURI)
  const base = ['blob:', 'data:'].includes(location.protocol) ? document.baseURI : new URL('.', location).href
  const gltf = await loader.parseAsync(await response.arrayBuffer(), base)
  const model = gltf.scene
  if (signal.aborted) {
    disposeAssetModel(model)
    throw new DOMException('Aborted', 'AbortError')
  }
  return model
}

export function disposeAssetModel(model: Group) {
  const textures = new Set<Texture>()
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.geometry.dispose()
    const mats = Array.isArray(node.material) ? node.material : [node.material]
    for (const m of mats) {
      for (const key of Object.keys(m)) {
        const value = m[key as keyof typeof m]
        if (value instanceof Texture) textures.add(value)
      }
      m.dispose()
    }
  })
  for (const tex of textures) tex.dispose()
}

export function prepareAssetFinishes(model: Group, uniforms: ReturnType<typeof createThermalUniforms>) {
  const wire = new MeshBasicMaterial({ color: '#bad8eb', wireframe: true, transparent: true, opacity: 0.55 })
  const shells = new Set<MeshStandardMaterial>()
  const glows: Object3D[] = []
  const assigned: { mesh: Mesh; source: Material | Material[]; surface: Material | Material[] }[] = []
  const finishes = new Map<string, MeshStandardMaterial>()
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    let names = '',
      ancestor: Object3D | null = node
    while (ancestor && ancestor !== model.parent) {
      names += ' ' + ancestor.name
      ancestor = ancestor.parent
    }
    const shell = !/PCB|GB205|GDDR|silicon|thermal.pipe|die.core/i.test(names)
    const lit = /LED.Logo|emissive/i.test(names)
    if (lit) glows.push(node)
    function material(original: Material) {
      const key = original.uuid + String(shell) + String(lit)
      const cached = finishes.get(key)
      if (cached) return cached
      const m =
        original instanceof MeshStandardMaterial
          ? original.clone()
          : new MeshStandardMaterial({
              color: 'color' in original && original.color instanceof Color ? original.color : 0x8d9390,
            })
      m.userData.originalOpacity = m.opacity
      m.userData.originalTransparent = m.transparent
      m.userData.originalDepthWrite = m.depthWrite
      if (/Heatsink.Fins/i.test(names)) m.userData.xrayDensity = 0.022
      if (lit && m.emissive.getHex() === 0) m.emissive.setRGB(0.8, 0.8, 0.8)
      if (shell) shells.add(m)
      finishes.set(key, finishSurface(m, uniforms, shell))
      return m
    }
    const source = node.material as Material | Material[]
    const surface = Array.isArray(source) ? source.map(material) : material(source)
    node.material = surface
    assigned.push({ mesh: node, source, surface })
  })
  let previousWire = false,
    previousTransparent = false
  return {
    glows,
    style(preset: StudioPreset, xray: number) {
      const transparent = xray > 0.001,
        blueprint = preset === 'blueprint'
      if (transparent !== previousTransparent) {
        for (const m of shells) {
          m.transparent = transparent || m.userData.originalTransparent
          m.depthWrite = transparent ? false : m.userData.originalDepthWrite
          m.needsUpdate = true
        }
        previousTransparent = transparent
      }
      if (blueprint !== previousWire) {
        for (const item of assigned) item.mesh.material = blueprint ? wire : item.surface
        previousWire = blueprint
      }
    },
    dispose() {
      for (const item of assigned) item.mesh.material = item.source
      for (const mat of finishes.values()) mat.dispose()
      wire.dispose()
    },
  }
}
