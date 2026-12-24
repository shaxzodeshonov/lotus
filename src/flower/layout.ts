import type { Glyphs } from '../text/atlas'
import { petalProfile, rng, type Petal } from './petals'

/** Which parametric surface a phrase lies on. Mirrored in GLSL `surf`. */
export const KIND = { petal: 0, podSide: 1, podTop: 2, seed: 3, stamen: 4, tube: 5, leaf: 6, ribbon: 7 } as const

export const POD = { y0: 0.1, height: 0.44, rBottom: 0.14, rTop: 0.34 }
export const STEM = { length: 5.7, radius: 0.09 }
export const PETIOLE = { length: 2.6, radius: 0.05 }
export const LEAVES = [{ radius: 1.18 }, { radius: 0.98 }]

/**
 * A ribbon of large phrases, one per language, that spirals out from the stem and around the
 * flower. `length` is the visible part; the belt itself is longer and keeps feeding new ones in.
 */
export const RIBBON = { em: 0.125, length: 25, r0: 0.7, r1: 3, y0: -2.9, y1: 0.05, speed: 0.55 }

/** How far petals reach inward past their base. */
export const BASE = 0.16

export interface Layout {
  count: number
  a: Float32Array // kind, id, s, l
  b: Float32Array // width, height, rotation, reference (radius, azimuth, or line height on petals)
  uv: Float32Array // atlas rect
  c: Float32Array // arrival time, baseline shift, seed, brightness
  phrase: Uint16Array
}

/** Phrases per em, normalised so tall scripts keep to the line height. */
interface Word {
  w: number
  h: number
  dy: number
}

const MAX_H = 0.98
const MID = 0.24 // em above the baseline that sits on the centre of the row

class Builder {
  a: number[] = []
  b: number[] = []
  uv: number[] = []
  extra: number[] = [] // brightness, height rank, baseline shift
  phrase: number[] = []
  rand = rng(2024)
  private deck: number[] = []

  constructor(private entries: Glyphs[], readonly words: Word[]) {}

  /** Next phrase no wider than `max` em. Dealing from a shuffled deck keeps languages evenly spread. */
  draw(max: number): number {
    if (this.deck.length < this.words.length) {
      const fresh = this.words.map((_, i) => i)
      for (let i = fresh.length - 1; i > 0; i--) {
        const k = Math.floor(this.rand() * (i + 1))
        ;[fresh[i], fresh[k]] = [fresh[k], fresh[i]]
      }
      this.deck.push(...fresh)
    }
    let best = -1
    // Near the end of a line, look for the phrase that fills it; otherwise take the next one.
    const closing = max < 10
    for (let i = 0; i < Math.min(closing ? 150 : 60, this.deck.length); i++) {
      const w = this.words[this.deck[i]].w
      if (w > max) continue
      if (i === 0 && !closing) {
        best = 0
        break
      }
      if (best < 0 || w > this.words[this.deck[best]].w) best = i
    }
    return best < 0 ? -1 : this.deck.splice(best, 1)[0]
  }

  /** Widest phrase that fits `max` em, picked among the few closest so tips do not repeat. */
  widest(max: number) {
    const fit = this.words.map((w, i) => [w.w, i]).filter(([w]) => w <= max * 1.02).sort((a, b) => b[0] - a[0])
    return fit.length ? fit[Math.floor(this.rand() * Math.min(6, fit.length))][1] : -1
  }

  put(kind: number, id: number, s: number, l: number, em: number, rot: number, ref: number, p: number, bright: number, rank: number) {
    const w = this.words[p]
    this.a.push(kind, id, s - Math.sin(rot) * w.dy * em, l + Math.cos(rot) * w.dy * em)
    this.b.push(w.w * em, w.h * em, rot, ref)
    this.uv.push(...this.entries[p].rect)
    this.extra.push(bright, rank, w.dy * em)
    this.phrase.push(p)
  }

  /** One justified line of writing, `width` long, centred on `center`. */
  line(width: number, em: number, center: number, place: (x: number, em: number, p: number) => void, gap = 0.26) {
    const row: number[] = []
    let used = 0
    // Short lines: one phrase that fills the width beats two with a hole beside them.
    if (width / em < 7.5) {
      const p = this.widest(width / em)
      if (p >= 0) {
        place(center, em * Math.min(1.3, width / em / this.words[p].w), p)
        return
      }
    }
    for (;;) {
      const p = this.draw((width - used) / em - (row.length ? gap : 0))
      if (p < 0) break
      used += (this.words[p].w + (row.length ? gap : 0)) * em
      row.push(p)
    }
    if (!row.length) {
      // Narrower than the shortest phrase: shrink that phrase to fit.
      let p = 0
      this.words.forEach((w, i) => w.w < this.words[p].w && (p = i))
      const k = width / (this.words[p].w * em)
      if (k > 0.15) place(center, em * k, p)
      return
    }
    // Leftover goes first into a little scaling, then into the gaps.
    const k = Math.min(row.length > 1 ? 1.12 : 1.4, width / used)
    const slack = row.length > 1 ? (width - used * k) / (row.length - 1) : 0
    let x = center - (used * k + slack * (row.length - 1)) / 2
    for (const p of row) {
      const w = this.words[p].w * em * k
      place(x + w / 2, em * k, p)
      x += w + gap * em * k + slack
    }
  }

  /** Closed ring of text at radius `r`; s is arc length at that radius. */
  ring(kind: number, id: number, r: number, l: number, em: number, bright: number, rank: number) {
    const turn = this.rand() * Math.PI * 2 * r
    const length = Math.PI * 2 * r - 0.26 * em
    if (length < em) return
    this.line(length, em, 0, (x, e, p) => this.put(kind, id, x + turn, l, e, 0, r, p, bright, rank))
  }
}

function petalText(B: Builder, petals: Petal[], em: number) {
  petals.forEach((P, id) => {
    const rank = (l: number) => 0.55 + 0.45 * Math.max(0, l / P.length)
    const half = (l: number) => petalProfile(l / P.length) * P.width
    const edge = em * 0.62

    // Rows across the petal, following the outline.
    const pitch = em * 0.86
    const n = Math.floor((P.length * 0.985) / pitch)
    // Outer layers continue inward past the base, closing the heart of the flower.
    for (let r = P.layer ? -Math.round(BASE / pitch) : 0; r < n; r++) {
      const l = (r + 0.5) * pitch
      const tip = l / P.length > 0.88 // measured at the row centre, or the last rows would vanish
      const w = 2 * ((tip ? half(l) : Math.min(half(l - pitch * 0.4), half(l + pitch * 0.4))) - edge * (tip ? 1.45 : 1.6))
      if (w < em * 0.3) continue
      B.line(w, em, 0, (x, e, p) => B.put(KIND.petal, id, x, l, e, 0, em, p, 0, rank(l)))
    }

    // Two fine, brighter lines along the outline.
    const outline: [number, number][] = []
    for (let i = 0; i <= 400; i++) {
      const v = 0.03 + (i / 400) * 0.965
      outline.push([half(v * P.length), v * P.length])
    }
    const at: number[] = [0]
    for (let i = 1; i < outline.length; i++)
      at.push(at[i - 1] + Math.hypot(outline[i][0] - outline[i - 1][0], outline[i][1] - outline[i - 1][1]))
    const total = at[at.length - 1]
    for (const side of [1, -1]) {
      for (let k = 0; k < 2; k++) {
        B.line(total * (k ? 0.985 : 1), edge, total * (k ? 0.4925 : 0.5), (x, e, p) => {
          let i = at.findIndex((d) => d >= x)
          if (i < 1) i = 1
          const f = (x - at[i - 1]) / (at[i] - at[i - 1])
          const ds = outline[i][0] - outline[i - 1][0]
          const dl = outline[i][1] - outline[i - 1][1]
          const m = Math.hypot(ds, dl)
          const inset = edge * (0.45 + k * 0.8)
          // Inward normal of the right-hand outline is (-dl, ds).
          const s = outline[i - 1][0] + ds * f - (dl / m) * inset
          const l = outline[i - 1][1] + dl * f + (ds / m) * inset
          B.put(KIND.petal, id, side * Math.max(0, s), l, e, Math.atan2(dl, side * ds), 0, p, k ? 0.6 : 1, rank(l))
        }, 0.25)
      }
    }
  })
}

function centerText(B: Builder, em: number) {
  const e = em * 0.8
  // Pod side: rings on a flaring cone.
  const rows = Math.floor(POD.height / (e * 0.86))
  for (let i = 0; i < rows; i++) {
    const l = (i + 0.5) * e * 0.86
    const r = POD.rBottom + (POD.rTop - POD.rBottom) * (l / POD.height) ** 0.8
    B.ring(KIND.podSide, 0, r, l, e, 0, 0.6)
  }
  // Pod top: concentric rings, a bright rim, and raised seeds.
  for (let r = POD.rTop - e * 0.5, i = 0; r > e * 0.6; r -= e * 0.86, i++) B.ring(KIND.podTop, 0, r, r, e, i < 2 ? 1 : 0, 0.62)
  const seeds: [number, number][] = [[0, 0]]
  for (let i = 0; i < 6; i++) seeds.push([0.115, (i / 6) * Math.PI * 2])
  for (let i = 0; i < 12; i++) seeds.push([0.235, ((i + 0.5) / 12) * Math.PI * 2])
  seeds.forEach(([r, a], id) => {
    const R = 0.034
    const se = e * 0.55
    for (let y = -R + se * 0.5; y < R; y += se * 0.86)
      B.line(2 * Math.sqrt(R * R - y * y), se, 0, (x, k, p) => B.put(KIND.seed, id, x + r * Math.sin(a), y + r * Math.cos(a), k, 0, 0, p, 0.5, 0.65))
  })
  // Stamens: each filament is a single phrase, standing in three rings.
  const N = 300
  for (let i = 0; i < N; i++) {
    let p = B.draw(9)
    while (B.words[p].w < 5.5) p = B.draw(9)
    const length = 0.4 + 0.14 * B.rand()
    const k = Math.min(em * 2.4, length / B.words[p].w)
    B.put(KIND.stamen, i, 0, 0.05 + (B.words[p].w * k) / 2, k, Math.PI / 2, i * 2.39996 + B.rand() * 0.1, p, 0.4, 0.6)
  }
}

function stemText(B: Builder, em: number) {
  const tube = (id: number, length: number, r: number, e: number) => {
    const pitch = e * 0.96
    for (let l = pitch / 2; l < length; l += pitch) B.ring(KIND.tube, id, r, l, e, 0, 0.5 * (l / length))
  }
  tube(0, STEM.length, STEM.radius, 0.0255)
  tube(1, PETIOLE.length, PETIOLE.radius, 0.0235)
  tube(2, PETIOLE.length, PETIOLE.radius, 0.0235)

  LEAVES.forEach(({ radius }, id) => {
    const e = em * 1.3
    let i = 0
    for (let r = radius - e * 0.5; r > e; r -= e * 0.86) B.ring(KIND.leaf, id, r, r, i++ ? e : e * 0.8, i === 1 ? 1 : 0, 0.2 + 0.2 * (r / radius))
    for (let r = e; r > 0.01; r -= 0.011) B.ring(KIND.leaf, id, r, r, 0.013, 1, 0.2)
    // Radial veins.
    const veins = 17
    for (let v = 0; v < veins; v++) {
      const from = 0.09
      const to = radius * 0.95
      B.line(to - from, e * 0.8, (from + to) / 2, (x, k, p) =>
        // Reference radius 1: s is then simply the angle.
        B.put(KIND.leaf, id, (v / veins) * Math.PI * 2 + 0.1 * Math.sin(v * 3), x, k, Math.PI / 2, 1, p, 1, 0.2 + 0.2 * (x / radius)))
    }
  })
}

function ribbonText(B: Builder) {
  const { em } = RIBBON
  const order = B.words.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const k = Math.floor(B.rand() * (i + 1))
    ;[order[i], order[k]] = [order[k], order[i]]
  }
  let s = 0
  const from = B.phrase.length
  for (const p of order) {
    const w = B.words[p].w * em
    B.put(KIND.ribbon, 0, s + w / 2, 0, em, 0, 0, p, 0, 0.5)
    s += w + em * 1.1
  }
  // The shader needs the length of the whole belt to wrap around.
  for (let i = from; i < B.phrase.length; i++) B.b[i * 4 + 3] = s
}

export function buildLayout(entries: Glyphs[], petals: Petal[], target: number): Layout {
  const words = entries.map<Word>((g) => {
    const k = Math.min(1, MAX_H / g.h)
    return { w: g.w * k, h: g.h * k, dy: k < 1 ? 0 : g.cy - MID }
  })
  const build = (em: number) => {
    const B = new Builder(entries, words)
    petalText(B, petals, em)
    centerText(B, em)
    stemText(B, em)
    ribbonText(B)
    return B
  }
  // The text size that spends the instance budget.
  let small = 0.008
  let large = 0.09
  for (let i = 0; i < 9; i++) {
    const mid = Math.sqrt(small * large)
    if (build(mid).phrase.length > target) small = mid
    else large = mid
  }
  const B = build(large)
  const count = B.phrase.length

  const c = new Float32Array(count * 4)
  const rand = rng(77)
  for (let i = 0; i < count; i++) {
    const bright = B.extra[i * 3]
    const rank = B.extra[i * 3 + 1]
    // Random arrivals, with a drift from the stem up to the petal tips. The last one lands at 4s.
    const arrive = 0.85 + 3.15 * Math.min(1, 0.72 * rand() + 0.28 * rank)
    c.set([arrive, B.extra[i * 3 + 2], rand(), bright], i * 4)
  }
  return {
    count,
    a: new Float32Array(B.a),
    b: new Float32Array(B.b),
    uv: new Float32Array(B.uv),
    c,
    phrase: new Uint16Array(B.phrase),
  }
}
