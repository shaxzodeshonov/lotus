import { LEAVES, POD, STEM } from './layout'

/** CPU mirrors of the GLSL surfaces, so the camera can aim at an exact line of text. */
export type P3 = [number, number, number]

export function stemPoint(y: number): P3 {
  const q = (0.08 - y) / STEM.length
  return [0.3 * Math.sin(q * 2.7), y, 0.1 * Math.sin(q * 2.2)]
}

const LEAF_AT: P3[] = [[-1.42, -3.05, 0.35], [1.5, -4.05, 0.55]]

/** `a` is the angle around the leaf, `q` goes from 0 at its centre to 1 at the rim. */
export function leafPoint(id: number, a: number, q: number): P3 {
  const r = q * LEAVES[id].radius
  const y = 0.16 * q * q + 0.055 * Math.sin(a * 5 + id * 2) * q ** 3 + 0.03 * Math.sin(a * 9 + 1) * q ** 4
  const x = Math.sin(a) * r
  const z = -Math.cos(a) * r
  const tx = id ? 0.72 : 0.62
  const tz = id ? -0.22 : 0.2
  const y1 = y * Math.cos(tx) - z * Math.sin(tx)
  const z1 = y * Math.sin(tx) + z * Math.cos(tx)
  const c = LEAF_AT[id]
  return [c[0] + x * Math.cos(tz) - y1 * Math.sin(tz), c[1] + x * Math.sin(tz) + y1 * Math.cos(tz), c[2] + z1]
}

export const podPoint = (a: number, r: number): P3 => [Math.sin(a) * r, POD.y0 + POD.height, -Math.cos(a) * r]
