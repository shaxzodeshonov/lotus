// Usage: node scripts/shoot.mjs [--t 1,3,6] [--size 1080x1920] [--out shots] [--q "extra=1&query=2"] [--url http://localhost:5173]
// Screenshots the scene frozen at each time, using the installed Chrome.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const args = Object.fromEntries(
  process.argv.slice(2).join('\n').split(/^--/m).filter(Boolean).map((s) => s.trim().split('\n')),
)
const times = (args.t ?? '2,4,6,9,11,14.5,18,21,23,27,30.6,33.5,37.6,42').split(',')
const [width, height] = (args.size ?? '1080x1920').split('x').map(Number)
const out = args.out ?? 'shots'
const url = args.url ?? 'http://localhost:5173'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'],
})
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
await Promise.all(
  times.map(async (t) => {
    const page = await context.newPage()
    page.on('console', (m) => (['error', 'warning'].includes(m.type()) || args.log) && console.log(`[t=${t}] ${m.text()}`))
    page.on('pageerror', (e) => console.log(`[t=${t}] ${e}`))
    await page.goto(`${url}/?t=${t}${args.q ? '&' + args.q : ''}`)
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 45000 })
    const file = `${out}/${args.name ?? 't'}${t.padStart(2, '0')}_${width}x${height}.png`
    await page.screenshot({ path: file })
    console.log(file)
  }),
)
await browser.close()
