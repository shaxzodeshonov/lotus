import * as THREE from 'three'
import type { Phrase } from '../data/phrases'
import { fontFor, loadFonts } from './fonts'

export interface Glyphs {
  /** u0, v0 (bottom), u1, v1 (top) */
  rect: [number, number, number, number]
  /** ink size and vertical centre, in em (font size = 1). Baseline is y = 0. */
  w: number
  h: number
  cy: number
}

export interface Atlas {
  texture: THREE.Texture
  canvas: HTMLCanvasElement
  entries: Glyphs[]
  size: number
  fontPx: number
}

interface Ink {
  left: number
  right: number
  up: number
  down: number
}

const PROBE = 200

/** Shelf packing, tallest first. Returns null when the phrases do not fit. */
function pack(ink: Ink[], px: number, size: number, pad: number) {
  const k = px / PROBE
  const boxes = ink
    .map((b, i) => ({
      i,
      w: Math.ceil((b.left + b.right) * k) + pad * 2,
      h: Math.ceil((b.up + b.down) * k) + pad * 2,
    }))
    .sort((a, b) => b.h - a.h || b.w - a.w)
  const shelves: { y: number; h: number; x: number }[] = []
  const at: { x: number; y: number; w: number; h: number }[] = []
  let bottom = 0
  for (const b of boxes) {
    if (b.w > size) return null
    let shelf = shelves.find((s) => s.x + b.w <= size && b.h <= s.h)
    if (!shelf) {
      if (bottom + b.h > size) return null
      shelf = { y: bottom, h: b.h, x: 0 }
      shelves.push(shelf)
      bottom += b.h
    }
    at[b.i] = { x: shelf.x, y: shelf.y, w: b.w, h: b.h }
    shelf.x += b.w
  }
  return at
}

export async function buildAtlas(phrases: Phrase[], maxAnisotropy: number, size = 4096): Promise<Atlas> {
  await loadFonts(phrases)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  const ink = phrases.map<Ink>((p) => {
    ctx.font = fontFor(p, PROBE)
    const m = ctx.measureText(p.text)
    return {
      left: m.actualBoundingBoxLeft,
      right: m.actualBoundingBoxRight,
      up: m.actualBoundingBoxAscent,
      down: m.actualBoundingBoxDescent,
    }
  })

  // Largest font size at which every phrase fits.
  const pad = Math.round(size / 256)
  let lo = 8
  let hi = 400
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (pack(ink, mid, size, pad)) lo = mid
    else hi = mid
  }
  const fontPx = lo
  const at = pack(ink, fontPx, size, pad)!
  const k = fontPx / PROBE

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = '#fff'
  const margin = 3 // texels of black kept around the ink inside the UV rect
  const entries = phrases.map<Glyphs>((p, i) => {
    const b = ink[i]
    const { x, y } = at[i]
    ctx.font = fontFor(p, fontPx)
    ctx.fillText(p.text, x + pad + b.left * k, y + pad + b.up * k)
    const x0 = x + pad - margin
    const y0 = y + pad - margin
    const w = (b.left + b.right) * k + margin * 2
    const h = (b.up + b.down) * k + margin * 2
    return {
      rect: [x0 / size, 1 - (y0 + h) / size, (x0 + w) / size, 1 - y0 / size],
      w: w / fontPx,
      h: h / fontPx,
      cy: (b.up - b.down) / 2 / PROBE,
    }
  })

  const texture = new THREE.CanvasTexture(canvas)
  texture.format = THREE.RedFormat // coverage only: a quarter of the memory of RGBA
  texture.colorSpace = THREE.NoColorSpace
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = maxAnisotropy
  return { texture, canvas, entries, size, fontPx }
}
