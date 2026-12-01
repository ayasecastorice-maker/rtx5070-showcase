import type { FrameAnchor, Sequence } from './AssetAdapter'

// Vite enumerates the bundled files at build time. In a source-only checkout the
// frame library is optional and the procedural renderer remains available.
const paths = Object.keys(import.meta.glob('/public/frames/{hero,explode}/*.webp')).sort()
const mappings = import.meta.glob<FrameAnchor[]>('./bakedAnchors.json', {
  import: 'default',
  eager: true,
})
const anchors = mappings['./bakedAnchors.json']

function readSequence(name: 'hero' | 'explode', expected: number): Sequence | undefined {
  const frames = paths
    .filter((path) => path.startsWith('/public/frames/' + name + '/'))
    .map((path) => import.meta.env.BASE_URL + path.slice('/public/'.length) + '?v=fe-casting-2')
  if (frames.length !== expected) return undefined
  return { frames, anchors: name === 'explode' ? anchors : undefined }
}

export const portableFrames = {
  hero: readSequence('hero', 30),
  explode: readSequence('explode', 45),
}
