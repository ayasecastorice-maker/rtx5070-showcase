import type { SceneMode } from './shaders'

export function viewAngles(mode: SceneMode, hero: number, spread: number): readonly [number, number, number] {
  switch (mode) {
    case 'hero':
      return [-0.194 - 0.34 * hero, 0.333 + 0.33 * hero, 0.050 + 0.06 * hero]
    case 'studio':
      return [-Math.PI + 0.34, -0.39, -0.035]
    case 'thermal':
      return [-0.45, Math.PI - 0.25, 0.055]
    case 'explode':
      return [0.075 - 1.04 * spread, 0.07 + 0.22 * spread, 0.14 * spread]
  }
}
