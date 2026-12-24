import { reducedMotion, params } from './params'
import type { Petal } from './flower/petals'

/** Length of the film in seconds; afterwards it holds and can be dragged. */
export const END = 42

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const moving = reducedMotion ? 0 : 1

/** Outer layers open first, seen from above; everything is open by 12s. */
export function petalBloom(p: Petal, t: number) {
  if (params.bloom !== undefined) return params.bloom
  const start = 6.7 + (3 - p.layer) * 0.75 + p.seed * 0.35
  const open = smoother(clamp01((t - start) / 2.7))
  // Then the petals breathe, in a wave that runs around the flower. Calmer while the camera
  // reads along a petal, so the words stay in frame.
  const calm = 1 - 0.8 * smooth(12, 13, t) * (1 - smooth(16, 17.5, t))
  const breath = 0.02 * Math.sin(t * 1.25 - p.azimuth * 2 + p.layer * 0.9) + 0.008 * Math.sin(t * 2.3 + p.seed * 40)
  return open * (1 - 0.022 * moving + breath * calm * moving)
}
export const centerBloom = (t: number) => params.bloom ?? smooth(8.6, 11.8, t)
export const captionOpacity = (t: number) => smooth(END - 3.4, END - 1.4, t)
export const swayAmount = (t: number) => moving * 1.35 * smooth(3.5, 7, t)

/** Sideways drift of the whole plant at height `y`. Mirrors `swayAt` in GLSL. */
export function swayAt(y: number, t: number): [number, number] {
  const k = swayAmount(t) * (Math.max(y + 5.6, 0) / 5.6) ** 2
  return [k * (0.055 * Math.sin(t * 0.55) + 0.02 * Math.sin(t * 1.13 + 1)), k * 0.035 * Math.sin(t * 0.43 + 2)]
}

/** A pulse of light climbs the stem (0..1) and runs out through the petals (1..2), again and again. */
export const PULSE = { start: 4.4, period: 5.6, speed: 0.62 }
export function pulseAt(t: number) {
  if (!moving || t < PULSE.start) return -9
  return ((t - PULSE.start) % PULSE.period) * PULSE.speed - 0.3
}

/** Scene time. Everything on screen is a function of `clock.t` alone. */
export const clock = {
  t: params.t ?? (reducedMotion ? END : 0),
  frozen: params.t !== undefined || reducedMotion,
  tick(delta: number) {
    // Clamped, so a hidden tab or a slow first frame pauses the film instead of skipping it.
    if (!this.frozen) this.t += Math.min(delta, 0.1)
  },
  replay() {
    if (!this.frozen) this.t = 0
  },
}
