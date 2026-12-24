// Draws the dotted lotus icon into public/. Run: node scripts/favicon.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const BASE = 54
const DOT = 3.6
const GAP = 7.1 // a dot this close to a petal in front is left out, which keeps petals apart
const ROWS = [1, 2, 3, 2, 1] // dots across a petal, from base to tip

// Front to back: angle from vertical (degrees), length, half width, colour at the base and tip.
const petals = [
  [0, 44, 7.6, [255, 182, 198], [255, 128, 166]],
  ...[-40, 40].map((a) => [a, 39.5, 7, [246, 98, 148], [234, 56, 124]]),
  ...[-74, 74].map((a) => [a, 28.8, 6, [212, 34, 110], [190, 16, 96]]),
]

const dots = []
for (const [deg, length, width, from, to] of petals) {
  const a = (deg * Math.PI) / 180
  const petal = []
  ROWS.forEach((n, i) => {
    const v = (i + 0.5) / (ROWS.length - 0.5)
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * width
      const x = 32 + Math.sin(a) * v * length + Math.cos(a) * u
      const y = BASE - Math.cos(a) * v * length + Math.sin(a) * u
      if (dots.some((d) => Math.hypot(d.x - x, d.y - y) < GAP)) continue
      petal.push({ x, y, r: DOT * (i === ROWS.length - 1 ? 0.88 : 1), c: from.map((f, j) => Math.round(f + (to[j] - f) * v)) })
    }
  })
  dots.push(...petal)
}
dots.push({ x: 32, y: 55, r: 4.7, c: [250, 178, 48] }) // the golden heart

const circles = dots
  .map(({ x, y, r, c }) => `  <circle cx="${+x.toFixed(1)}" cy="${+y.toFixed(1)}" r="${+r.toFixed(1)}" fill="#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}"/>`)
  .join('\n')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n${circles}\n</svg>\n`
mkdirSync('public', { recursive: true })
writeFileSync('public/favicon.svg', svg)

// Phones want a solid square PNG for the home screen.
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 180, height: 180 } })
await page.setContent(`<body style="margin:0;background:#050308;display:grid;place-items:center;height:180px">${svg.replace('<svg', '<svg width="136"')}`)
await page.screenshot({ path: 'public/apple-touch-icon.png' })
await browser.close()
console.log(`${dots.length} dots, x ${Math.min(...dots.map((d) => d.x - d.r)).toFixed(1)}..${Math.max(...dots.map((d) => d.x + d.r)).toFixed(1)}, y ${Math.min(...dots.map((d) => d.y - d.r)).toFixed(1)}..${Math.max(...dots.map((d) => d.y + d.r)).toFixed(1)}`)
