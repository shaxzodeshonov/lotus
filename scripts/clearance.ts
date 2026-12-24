// Checks how close the camera comes to any petal over the whole film. Run: npx tsx scripts/clearance.ts
Object.assign(globalThis, { location: { search: '' }, matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 } })
const { makePetals, petalPoint, petalProfile } = await import('../src/flower/petals')
const { makeCameraPath } = await import('../src/camera')
const { petalBloom, END } = await import('../src/timeline')
const { leafPoint, podPoint, stemPoint } = await import('../src/flower/points')

const rest: number[][] = []
for (let y = -5.6; y < 0; y += 0.05) rest.push([...stemPoint(y), 0.09])
for (let a = 0; a < 6.28; a += 0.1) {
  for (const id of [0, 1]) for (let q = 0; q <= 1; q += 0.08) rest.push([...leafPoint(id, a, q), 0])
  for (const r of [0.1, 0.2, 0.34]) rest.push([...podPoint(a, r), 0.05])
}

const petals = makePetals()
for (const [name, aspect] of [['9:16', 9 / 16], ['16:9', 16 / 9]] as const) {
  const path = makeCameraPath(aspect)
  let worst = { d: Infinity, t: 0 }
  const low: number[] = []
  let other = { d: Infinity, t: 0 }
  let speed = { v: 0, t: 0 }
  let last: number[] | undefined
  for (let t = 0; t <= END + 90; t += 0.05) {
    const p = path(t)
    const c = [p.x + Math.sin(p.az) * Math.cos(p.el) * p.d, p.y + Math.sin(p.el) * p.d, p.z + Math.cos(p.az) * Math.cos(p.el) * p.d]
    if (last) {
      const v = Math.hypot(c[0] - last[0], c[1] - last[1], c[2] - last[2]) / 0.05
      if (v > speed.v) speed = { v, t }
    }
    last = c
    let here = Infinity
    for (const [x, y, z, r] of rest) {
      const d = Math.hypot(x - c[0], y - c[1], z - c[2]) - r
      here = Math.min(here, d)
      if (d < other.d) other = { d, t }
    }
    for (const petal of petals) {
      const b = petalBloom(petal, t)
      for (let i = 0; i <= 16; i++)
        for (let k = -4; k <= 4; k++) {
          const v = i / 16
          const q = petalPoint(petal, (k / 4) * petalProfile(v) * petal.width, v * petal.length, b)
          const d = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2])
          here = Math.min(here, d)
          if (d < worst.d) worst = { d, t }
        }
    }
    const s = Math.floor(t)
    if (s <= END) low[s] = Math.min(low[s] ?? Infinity, here)
  }
  console.log(`${name} nearest surface per second: ${low.map((d, i) => `${i}:${d.toFixed(2)}`).join(" ")}`)
  console.log(`${name}: closest petal ${worst.d.toFixed(2)} at t=${worst.t.toFixed(2)}s, closest other part ${other.d.toFixed(2)} at t=${other.t.toFixed(2)}s, top camera speed ${speed.v.toFixed(1)}/s at t=${speed.t.toFixed(2)}s`)
}
