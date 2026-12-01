function smoothRunout(distance: number) {
  const t = Math.max(0, Math.min(1, distance))
  return t * t * (3 - 2 * t)
}

/** Section of the seven-blade impeller, in rotor space (+Z towards the intake). */
export function fanBladePoint(span: number, chord: number, underside = false): [number, number, number] {
  const radius = .292 + .633 * span
  const bow = Math.sin(Math.PI * span)
  // Seen axially, the daylight between adjacent vanes stays open from the
  // collar to the tip ring. The sweep starts immediately outside the collar.
  const leadingAngle = -.43 + span * (.49 + .12 * span)
  const width = .684 + .035 * span + .013 * bow
  const angle = leadingAngle + width * chord
  const pitch = .097 - .035 * span
  const camber = (.037 + .015 * bow) * 4 * chord * (1 - chord) * (1 - .56 * chord)
  // The rounded mold junction rolls the vane into the hub and tip band.
  // Its influence is restricted to their immediate edges.
  const rootBlend = Math.max(0, 1 - Math.abs(radius - .337) / .064) ** 2
  const tipBlend = Math.max(0, 1 - Math.abs(radius - .916) / .042) ** 2
  const rootRunout = smoothRunout((radius - .337) / .085)
  const tipRunout = smoothRunout((.916 - radius) / .052)
  const free = .008 + .011 * span + pitch * (1 - chord) + camber
  const rootSeat = .030 + .052 * (1 - chord)
  const tipSeat = .020 + .050 * (1 - chord)
  const center = free + (1 - rootRunout) * (rootSeat - free) + (1 - tipRunout) * (tipSeat - free)
  const halfThickness = (.026 - .010 * span + .029 * rootBlend + .019 * tipBlend)
    * Math.sqrt(chord) * (1 - chord) * (1.25 - .45 * chord)
  return [radius * Math.cos(angle), radius * Math.sin(angle), center + (underside ? -halfThickness : halfThickness)]
}
