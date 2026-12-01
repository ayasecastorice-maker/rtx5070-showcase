// x16 has 11 contacts before the key and 71 after it, on each face.
// The insertion edge is +Y in board coordinates. Keep the two banks in
// the same model units as the substrate so the software and WebGL views agree.
export const edgeContacts = [
  { first: -1.612, count: 11 },
  { first: -1.335, count: 71 },
]
export const contactPitch = .0213
export const contactWidth = .0146
export const contactRoot = 1.197
export const contactEnd = 1.294
export const edgeBanks = [[-1.62, -1.391], [-1.357, .185]] as const
export const bevelStart = 1.298
export const insertionEdge = 1.31

export function tabOutline(edgeY: number): [number, number][] {
  const [[left, keyStart], [keyEnd, right]] = edgeBanks
  return [
    [left,.90], [.346,.90], [.346,1.18], [.474,1.18], [.474,1.227], [.431,1.262],
    [.302,1.262], [.302,1.164], [right,1.164], [right,edgeY], [keyEnd,edgeY],
    [keyEnd,1.181], [keyStart,1.181], [keyStart,edgeY], [left,edgeY],
  ]
}
