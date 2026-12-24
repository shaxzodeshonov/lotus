/** URL switches. `?t=SECONDS` freezes the scene; the others isolate parts while developing. */
const q = new URLSearchParams(location.search)
const num = (k: string) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : undefined)

export const params = {
  t: num('t'),
  bloom: num('bloom'), // force every petal to this bloom
  only: num('only'), // show a single petal
  cam: q.get('cam')?.split(',').map(Number), // azimuth, elevation, half width, target x, y, z
  count: num('count'),
  atlas: q.has('atlas'),
}

export const isMobile =
  matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

export const INSTANCES = params.count ?? (isMobile ? 11000 : 22000)
