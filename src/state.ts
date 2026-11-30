import { create } from 'zustand'

export type Quality = 'Ultra' | 'Balanced' | 'Lite'
export const qualities: Quality[] = ['Ultra', 'Balanced', 'Lite']
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const compactQuery = window.matchMedia('(max-width: 734px), (pointer: coarse)')
let manuallySelected = false
let rendererName = ''

export function isSoftwareGPU() {
  return /swiftshader|llvmpipe|software|microsoft basic/i.test(rendererName)
}

function initialQuality(): Quality {
  if (motionQuery.matches) return 'Lite'
  try {
    const saved = localStorage.getItem('5070.quality') as Quality
    if (qualities.includes(saved)) {
      manuallySelected = true
      return saved
    }
  } catch {
    /* Private browsing can disable storage. */
  }
  if (compactQuery.matches || isSoftwareGPU()) return 'Lite'
  if (/iris|uhd|hd graphics|radeon\(tm\) graphics|vega [368]|intel.*graphics/i.test(rendererName))
    return 'Balanced'
  if (/geforce (rtx|gtx)|radeon rx|apple m[1-9].*(pro|max|ultra)/i.test(rendererName)) return 'Ultra'
  return navigator.hardwareConcurrency >= 10 ? 'Ultra' : 'Balanced'
}

interface Showcase {
  quality: Quality
  reducedMotion: boolean
  thermal: boolean
  load: number
  sound: boolean
  heroProgress: number
  explodeProgress: number
  pageProgress: number
  section: string
  setQuality: (quality: Quality) => void
  setThermal: (thermal: boolean) => void
  setLoad: (load: number) => void
}

export const useShowcase = create<Showcase>((set) => ({
  quality: initialQuality(),
  reducedMotion: motionQuery.matches,
  thermal: false,
  load: 60,
  sound: false,
  heroProgress: 0,
  explodeProgress: 0,
  pageProgress: 0,
  section: 'overview',
  setQuality: (quality) => {
    manuallySelected = true
    try {
      localStorage.setItem('5070.quality', quality)
    } catch {
      /* Optional preference. */
    }
    set({ quality })
  },
  setThermal: (thermal) => set({ thermal }),
  setLoad: (load) => set({ load: Math.min(100, Math.max(20, load)) }),
}))

export function configureGPU(name: string) {
  if (name === rendererName) return
  rendererName = name
  if (!manuallySelected) useShowcase.setState({ quality: initialQuality() })
}

compactQuery.addEventListener('change', () => {
  if (!manuallySelected) useShowcase.setState({ quality: initialQuality() })
})
motionQuery.addEventListener('change', (event) => {
  useShowcase.setState({ reducedMotion: event.matches, quality: initialQuality() })
})
