// Plays the film in a visible Chrome window and reports frame times.
// Usage: node scripts/perf.mjs [width] [height] [deviceScaleFactor] [low]
import { chromium } from 'playwright-core'
const [w = 1920, h = 1080, dpr = 1, gpu] = process.argv.slice(2)
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--use-angle=d3d11', gpu === 'low' ? '--force_low_power_gpu' : '--force_high_performance_gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--window-position=0,0'],
})
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr })
await page.goto('http://localhost:5173/')
await page.waitForFunction(() => window.__ready === true, null, { timeout: 45000 })
const r = await page.evaluate(async () => {
  const gl = document.querySelector('canvas').getContext('webgl2')
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const px = new Uint8Array(4)
  const times = []
  const t0 = performance.now()
  let last = t0
  while (last - t0 < (window.__secs ?? 42) * 1000) {
    await new Promise(requestAnimationFrame)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) // wait for the GPU, so times are real
    const n = performance.now()
    times.push([n - last, (n - t0) / 1000])
    last = n
  }
  const windows = {}
  for (const [name, a, b] of [['fly-in 0-4', 0, 4], ['bud 4-7', 4, 7], ['bloom 7-12', 7, 12], ['petal 12-17', 12, 17], ['under + stem 17-24', 17, 24], ['leaf 24-29', 24, 29], ['heart 29-36', 29, 36], ['end 36-42', 36, 42]]) {
    const d = times.filter((x) => x[1] >= a && x[1] < b).map((x) => x[0]).sort((x, y) => x - y)
    windows[name] = `median ${d[d.length >> 1].toFixed(1)} ms, 95% ${d[Math.floor(d.length * 0.95)].toFixed(1)} ms`
  }
  return { gpu: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), size: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, ...windows }
})
console.log(r)
await browser.close()
