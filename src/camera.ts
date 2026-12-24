import * as THREE from 'three'
import { makePetals, petalPoint } from './flower/petals'
import { leafPoint, podPoint, stemPoint, type P3 } from './flower/points'
import { params } from './params'
import { END, swayAt } from './timeline'

export const FOV = 35

const deg = Math.PI / 180

/**
 * The camera is a point on a sphere around a moving target. Distance is not keyed directly:
 * each key says how much must fit in frame (half width and half height, world units), so the
 * same path works at 9:16 and 16:9.
 */
interface Key {
  t: number
  az: number
  el: number
  hw: number
  hh: number
  at: P3
  roll?: number
  skin?: number // distance from the target axis to its surface
}

const petals = makePetals()

/** Aim square at a line of text on a petal of the outer layer, the one nearest to azimuth `az`. */
function onPetal(t: number, az: number, v: number, bloom: number, frame: Pick<Key, 'hw' | 'hh' | 'roll'>, lean = 0): Key {
  const turn = (a: number) => a - 360 * Math.round((a - az) / 360) // same angle, on the lap nearest to az
  const p = petals.filter((q) => q.layer === 3).sort((a, b) => Math.abs(turn(a.azimuth / deg) - az) - Math.abs(turn(b.azimuth / deg) - az))[0]
  const l = v * p.length
  const at = petalPoint(p, 0, l, bloom)
  const [a, b] = [petalPoint(p, 0, l - 0.05, bloom), petalPoint(p, 0, l + 0.05, bloom)]
  const up = Math.atan2(b[1] - a[1], Math.hypot(b[0], b[2]) - Math.hypot(a[0], a[2])) / deg
  // Closed petals are read from outside, open ones from above; either way across the midrib.
  const el = bloom < 0.5 ? up - 90 : 90 - Math.abs(up)
  return { t, az: turn(p.azimuth / deg), el: el + lean, at, ...frame }
}
/** Rings of text on the leaf and the seed pod read upright on the side facing away from the camera. */
const onLeaf = (t: number, az: number, q: number, k: Omit<Key, 't' | 'az' | 'at'>): Key => ({ t, az, at: leafPoint(1, -az * deg, q), ...k })
const onPod = (t: number, az: number, r: number, k: Omit<Key, 't' | 'az' | 'at'>): Key => ({ t, az, at: podPoint(-az * deg, r), ...k })
const onStem = (t: number, az: number, y: number, k: Omit<Key, 't' | 'az' | 'at'>): Key => ({ t, az, at: stemPoint(y), skin: 0.09, ...k })

const KEYS: Key[] = [
  // Inside the storm of words, sweeping round as the bud forms
  { t: 0, az: -75, el: -10, hw: 1.7, hh: 1.5, at: [0, 0.1, 0], roll: 14 },
  { t: 4, az: -14, el: 5, hw: 1.3, hh: 1.6, at: [0, 0.5, 0], roll: 0 },
  // Close on the bud: first words to read
  onPetal(5.7, 12, 0.5, 0, { hw: 0.24, hh: 0.17, roll: -5 }),
  onPetal(6.6, 20, 0.6, 0, { hw: 0.27, hh: 0.19, roll: -4 }),
  // Up and over: the bloom from straight above
  { t: 8.7, az: 62, el: 62, hw: 2.0, hh: 1.8, at: [0, 0.35, 0], roll: 8 },
  { t: 11, az: 122, el: 83, hw: 2.5, hh: 2.45, at: [0, 0.2, 0], roll: 16 },
  // Read along a petal, from heart to tip
  onPetal(12.4, 146, 0.85, 1, { hw: 0.95, hh: 0.62, roll: 10 }, -14), // come down outside the inner petals
  onPetal(13.6, 148, 0.64, 1, { hw: 0.24, hh: 0.16, roll: 5 }, -22),
  onPetal(15.8, 148, 0.87, 1, { hw: 0.2, hh: 0.14, roll: -5 }, -22),
  // Over the edge and under the flower
  { t: 18, az: 232, el: -34, hw: 2.1, hh: 1.6, at: [0, -0.15, 0], roll: -10 },
  // Spiral down the stem
  onStem(20.3, 292, -1.05, { el: -6, hw: 0.12, hh: 0.06, roll: -4 }),
  onStem(23.2, 385, -1.9, { el: 6, hw: 0.115, hh: 0.055, roll: 5 }),
  // Glide round a leaf
  { t: 24.5, az: 396, el: 26, hw: 0.75, hh: 0.55, at: [0.95, -3.5, 0.35], roll: 6 },
  onLeaf(26, 410, 0.62, { el: 60, hw: 0.32, hh: 0.21, roll: 4 }),
  onLeaf(28, 446, 0.74, { el: 64, hw: 0.27, hh: 0.18, roll: -4 }),
  // Rise, then fall into the golden heart
  { t: 29.6, az: 482, el: 12, hw: 2.3, hh: 1.7, at: [0, -1.1, 0], roll: -8 },
  { t: 31.2, az: 532, el: 50, hw: 1.9, hh: 1.5, at: [0, 0.2, 0], roll: -5 },
  onPod(33.2, 590, 0.16, { el: 62, hw: 0.21, hh: 0.14, roll: 0 }),
  onPod(35, 622, 0.2, { el: 64, hw: 0.2, hh: 0.13, roll: 4 }),
  onPod(36, 648, 0.06, { el: 74, hw: 0.75, hh: 0.55, roll: 4 }),
  // Low and wide, then the whole flower
  { t: 37.6, az: 694, el: 14, hw: 2.5, hh: 1.9, at: [0, -0.3, 0], roll: 3 },
  { t: END, az: 738, el: 34, hw: 2.75, hh: 4.2, at: [0, -2.35, 0], roll: 0 },
]

/** Monotone cubic interpolation (Fritsch-Carlson): smooth velocity and no overshoot between keys. */
function spline(xs: number[], ys: number[]) {
  const n = xs.length
  const h = xs.slice(1).map((x, i) => x - xs[i])
  const d = h.map((w, i) => (ys[i + 1] - ys[i]) / w)
  const m = ys.map((_, i) => {
    if (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0) return 0
    const w1 = 2 * h[i] + h[i - 1]
    const w2 = h[i] + 2 * h[i - 1]
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
  })
  return (x: number) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (x > xs[i + 1]) i++
    const s = (x - xs[i]) / h[i]
    const s2 = s * s
    const s3 = s2 * s
    return (
      (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h[i] * m[i] + (3 * s2 - 2 * s3) * ys[i + 1] + (s3 - s2) * h[i] * m[i + 1]
    )
  }
}

export function makeCameraPath(aspect: number) {
  const tanV = Math.tan((FOV / 2) * deg)
  const ts = KEYS.map((k) => k.t)
  const track = (get: (k: Key) => number) => spline(ts, KEYS.map(get))
  const az = track((k) => k.az * deg)
  const el = track((k) => k.el * deg)
  const logD = track((k) => Math.log(Math.max(k.hw / (tanV * aspect), k.hh / tanV) + (k.skin ?? 0)))
  const x = track((k) => k.at[0])
  const y = track((k) => k.at[1])
  const z = track((k) => k.at[2])
  const roll = track((k) => (k.roll ?? 0) * deg)
  return (t: number) => {
    const p = { az: az(t), el: el(t), d: Math.exp(logD(t)), x: x(t), y: y(t), z: z(t), roll: roll(t) }
    // Close up, move with the swaying plant so the words hold still enough to read.
    const near = 1 - THREE.MathUtils.smoothstep(p.d, 1.2, 4)
    const [sx, sz] = swayAt(p.y, t)
    p.x += sx * near
    p.z += sz * near
    // After the film the camera keeps circling, slowly.
    const late = Math.max(0, t - END + 1.5)
    p.az += 4 * deg * (late - 2 * (1 - Math.exp(-late / 2)))
    return p
  }
}

export type Path = ReturnType<typeof makeCameraPath>

/** Drag and zoom, only added on top once the film has ended. */
export const orbit = { az: 0, el: 0, zoom: 0, azTo: 0, elTo: 0, zoomTo: 0 }

export function placeCamera(camera: THREE.PerspectiveCamera, path: Path, t: number, aspect: number) {
  const p = path(t)
  if (params.cam) {
    const [a = 0, e = 20, hw = 2.5, x = 0, y = 0.3, z = 0] = params.cam
    Object.assign(p, { az: a * deg, el: e * deg, d: hw / (Math.tan((FOV / 2) * deg) * Math.min(aspect, 1)), x, y, z, roll: 0 })
  }
  // Zooming in after the film heads for the flower, not the middle of the stem.
  const k = THREE.MathUtils.smoothstep(-orbit.zoom, 0, 1)
  p.y = THREE.MathUtils.lerp(p.y, 0.4, k)
  const az = p.az + orbit.az
  const el = THREE.MathUtils.clamp(p.el + orbit.el, -1.2, 1.5)
  const d = p.d * Math.exp(orbit.zoom)
  camera.position.set(p.x + Math.sin(az) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z + Math.cos(az) * Math.cos(el) * d)
  camera.lookAt(p.x, p.y, p.z)
  camera.rotateZ(p.roll)
  camera.updateMatrixWorld()
  const near = Math.max(0.01, d * 0.08)
  if (camera.near !== near || camera.fov !== FOV) {
    camera.near = near
    camera.far = 60
    camera.fov = FOV
    camera.updateProjectionMatrix()
  }
}
