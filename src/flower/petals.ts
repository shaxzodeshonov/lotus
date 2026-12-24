/** Per-petal parameters and a CPU copy of the petal outline used for text layout. */

export interface Petal {
  azimuth: number
  layer: number // 0 = innermost
  length: number
  width: number // half width at the broadest point
  r0: number // distance of the base from the axis
  y0: number
  closed: [number, number] // angle from vertical at base and tip, radians
  open: [number, number]
  cupClosed: number // half angle of the cross-section arc
  cupOpen: number
  curl: number // backward reflex of the tip
  seed: number
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** How far the closed tips sweep upward, giving the bud its point (relative to petal length). */
export const BUD_TIP = 0.17

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const deg = Math.PI / 180

const LAYERS = [
  { n: 6, length: 1.2, width: 0.35, r0: 0.17, y0: 0.06, closed: [48, -75], open: [50, 16], cup: [1.25, 0.95], curl: 0.02 },
  { n: 7, length: 1.68, width: 0.45, r0: 0.19, y0: 0.04, closed: [54, -75], open: [66, 32], cup: [1.2, 0.85], curl: 0.04 },
  { n: 7, length: 1.98, width: 0.52, r0: 0.21, y0: 0.02, closed: [58, -78], open: [81, 52], cup: [1.15, 0.78], curl: 0.07 },
  { n: 8, length: 2.12, width: 0.56, r0: 0.22, y0: 0.0, closed: [62, -82], open: [98, 74], cup: [1.1, 0.7], curl: 0.1 },
]

export function makePetals(): Petal[] {
  const rand = rng(11)
  const j = (amount: number) => (rand() * 2 - 1) * amount
  return LAYERS.flatMap((L, layer) =>
    Array.from({ length: L.n }, (_, i) => {
      const tilt = j(5)
      return {
        azimuth: (i / L.n) * Math.PI * 2 + (layer + 3) * GOLDEN + j(0.09),
        layer,
        length: L.length * (1 + j(0.05)),
        width: L.width * (1 + j(0.05)),
        r0: L.r0 + (i % 2) * 0.012,
        y0: L.y0,
        closed: [L.closed[0] * deg, L.closed[1] * deg] as [number, number],
        open: [(L.open[0] + tilt) * deg, (L.open[1] + tilt + j(5)) * deg] as [number, number],
        cupClosed: L.cup[0],
        cupOpen: L.cup[1] * (1 + j(0.1)),
        curl: L.curl * (1 + j(0.4)),
        seed: rand(),
      }
    }),
  )
}

/** Outline: half width at v, relative to the broadest point. Mirrors `petalProfile` in GLSL. */
export function petalProfile(v: number) {
  const x = Math.min(1, Math.max(0, v))
  const t = Math.min(1, x / 0.52)
  return ((0.3 + 0.7 * t * t * (3 - 2 * t)) * (1 - x ** 4)) / 0.93
}

const smooth01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** Mirrors `petal` in GLSL (used only to check the camera path for clearance). */
export function petalPoint(p: Petal, s: number, l: number, b: number): [number, number, number] {
  const mix = (a: number, c: number) => a + (c - a) * b
  const v = l / p.length
  const a0 = mix(p.closed[0], p.open[0])
  const k = mix(p.closed[1], p.open[1]) - a0
  const a = a0 + k * v
  const cup = mix(p.cupClosed, p.cupOpen)
  const R = (p.width / cup) * (0.4 + 0.6 * petalProfile(v))
  const tuck = 0.026 * (p.layer + 1) * (s / p.width) * (1 - b) * smooth01(v / 0.25) * (1 - Math.max(0, v) ** 6)
  const lift = R * (1 - Math.cos(s / R)) - p.curl * b * Math.max(0, v) ** 5 - BUD_TIP * p.length * (1 - b) * Math.max(0, v) ** 7 - tuck
  const rad = p.r0 + (p.length * (Math.cos(a0) - Math.cos(a))) / k - Math.cos(a) * lift
  const y = p.y0 + (p.length * (Math.sin(a) - Math.sin(a0))) / k + Math.sin(a) * lift
  const t = R * Math.sin(s / R)
  const sa = Math.sin(p.azimuth)
  const ca = Math.cos(p.azimuth)
  return [sa * rad + ca * t, y, ca * rad - sa * t]
}
