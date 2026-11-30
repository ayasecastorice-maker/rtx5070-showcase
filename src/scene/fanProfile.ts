/** Section of the seven-blade impeller, in rotor space (+Z towards the intake). */
export function fanBladePoint(span: number, chord: number, underside = false): [number, number, number] {
  const radius = .292 + .633 * span
  const bow = Math.sin(Math.PI * span)
  // The tip sweeps back farther than the root. The gap opens into a narrow
  // crescent as the blades approach the rotating ring.
  const leadingAngle = -.39 + span * (.22 + span * (.73 - .26 * span))
  const width = .817 - .036 * span + .012 * bow
  const angle = leadingAngle + width * chord
  const pitch = .088 - .023 * span
  const crest = .29 + .074 * span
  const distance = (chord - crest) / (chord < crest ? crest : 1 - crest)
  const camber = (.027 + .013 * bow + .008 * span) * (1 - distance * distance)
  const root = Math.min(1, span / .16)
  const setback = .029 * (1 - root * root * (3 - 2 * root))
  const center = .015 + .008 * span + pitch * (1 - chord) + camber - setback
  // Square-root rise at the nose gives the two skins a common rounded leading
  // edge. Thickness decays towards the trailing edge and the molded tip band.
  const halfThickness = (.030 - .012 * span) * Math.sqrt(chord) * (1 - chord) * (1.20 - .45 * chord)
  return [radius * Math.cos(angle), radius * Math.sin(angle), center + (underside ? -halfThickness : halfThickness)]
}
