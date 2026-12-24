// Behaviour checks: replay, drag, reduced motion, mobile, plus a contact sheet of the camera move.
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
mkdirSync('shots', { recursive: true })
const url = process.argv[2] ?? 'http://localhost:5173'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const ready = (p) => p.waitForFunction(() => window.__ready === true, null, { timeout: 45000 })
const hud = (p) => p.evaluate(() => document.querySelector('.hud').innerText.replace(/\s+/g, ' '))
const caption = (p) => p.evaluate(() => Number(document.querySelector('.caption').style.opacity).toFixed(2))
const same = (a, b) => Buffer.compare(a, b) === 0

const sheet = async () => {
  const ts = [0.6, 1.8, 4, 5.7, 7.6, 8.7, 11, 12.4, 13.4, 15.8, 16.9, 18, 19.3, 21.5, 24.2, 25, 29.2, 31.8, 36, 39.5]
  const c = await browser.newContext({ viewport: { width: 360, height: 640 } })
  const files = []
  for (let i = 0; i < ts.length; i += 5)
    files.push(...(await Promise.all(ts.slice(i, i + 5).map(async (t) => {
      const p = await c.newPage()
      await p.goto(`${url}/?t=${t}`)
      await ready(p)
      const b = await p.screenshot()
      await p.close()
      return [t, b.toString('base64')]
    }))))
  const p = await browser.newPage({ viewport: { width: 1840, height: 1310 } })
  await p.setContent(`<body style="margin:0;background:#333;color:#fff;font:14px monospace;display:grid;grid-template-columns:repeat(10,184px);align-content:start">${files.map(([t, b]) => `<div>${t}s<br><img width=182 src="data:image/png;base64,${b}"></div>`).join('')}`)
  await p.screenshot({ path: 'shots/sheet.png', clip: { x: 0, y: 0, width: 1840, height: 690 } })
}

const live = async () => {
  const p = await browser.newPage({ viewport: { width: 540, height: 960 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await p.goto(url)
  await ready(p)
  console.log('start    ', await hud(p))
  await p.waitForTimeout(6000)
  console.log('after 6s ', await hud(p))
  await p.keyboard.press('r')
  await p.waitForTimeout(400)
  console.log('after R  ', await hud(p))
  await p.waitForTimeout(43500)
  console.log('at end   ', await hud(p), 'caption', await caption(p))
  await p.mouse.move(270, 500)
  await p.mouse.down()
  await p.mouse.move(420, 540, { steps: 8 })
  await p.mouse.up()
  await p.waitForTimeout(1200)
  await p.screenshot({ path: 'shots/dragged.png' })
  for (let i = 0; i < 12; i++) await p.mouse.wheel(0, -150)
  await p.waitForTimeout(1500)
  await p.screenshot({ path: 'shots/zoomed.png' })
  console.log('errors   ', errors)
}

const reduced = async () => {
  const c = await browser.newContext({ viewport: { width: 540, height: 960 }, reducedMotion: 'reduce' })
  const p = await c.newPage()
  await p.goto(url)
  await ready(p)
  await p.waitForTimeout(1200) // counters fade in
  const a = await p.screenshot()
  await p.waitForTimeout(1500)
  console.log('reduced motion: finished flower', await hud(p), 'caption', await caption(p), 'still:', same(a, await p.screenshot()))
}

const mobile = async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  const p = await c.newPage()
  await p.goto(`${url}/?t=42`)
  await ready(p)
  console.log('mobile:', await hud(p), await p.evaluate(() => { const k = document.querySelector('canvas'); return `canvas ${k.width}x${k.height}` }))
  await p.screenshot({ path: 'shots/mobile.png' })
}
await Promise.all([sheet(), live(), reduced(), mobile()])
await browser.close()
