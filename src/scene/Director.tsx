import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import { makeCameraPath, orbit, placeCamera } from '../camera'
import { phrases } from '../data/phrases'
import type { Layout } from '../flower/layout'
import { captionOpacity, clock, END } from '../timeline'

export interface HudRefs {
  sentences: RefObject<HTMLSpanElement | null>
  languages: RefObject<HTMLSpanElement | null>
  caption: RefObject<HTMLParagraphElement | null>
}

/** Number of sorted values that are <= t. */
function countUpTo(sorted: Float32Array, t: number) {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] <= t) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Advances time, moves the camera, updates the counters and handles input. */
export function Director({ layout, hud }: { layout: Layout; hud: HudRefs }) {
  const { size, camera, gl } = useThree()
  const aspect = size.width / size.height
  const path = useMemo(() => makeCameraPath(aspect), [aspect])

  const arrivals = useMemo(() => {
    const all = new Float32Array(layout.count)
    const first = new Map<string, number>()
    for (let i = 0; i < layout.count; i++) {
      const t = (all[i] = layout.c[i * 4])
      const lang = phrases[layout.phrase[i]].lang
      first.set(lang, Math.min(first.get(lang) ?? Infinity, t))
    }
    return { all: all.sort(), languages: new Float32Array(first.values()).sort() }
  }, [layout])

  useEffect(() => {
    const el = gl.domElement
    const pointers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const free = () => clock.t >= END - 1.4 // once the caption is up
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      pinch = 0
      el.setPointerCapture(e.pointerId)
      if (free()) el.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      p.x = e.clientX
      p.y = e.clientY
      if (!free()) return
      if (pointers.size === 1) {
        orbit.azTo -= dx * 0.006
        orbit.elTo = THREE.MathUtils.clamp(orbit.elTo + dy * 0.005, -0.75, 1.2)
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) zoom(Math.log(pinch / dist))
        pinch = dist
      }
    }
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      pinch = 0
      el.style.cursor = ''
    }
    const zoom = (by: number) => (orbit.zoomTo = THREE.MathUtils.clamp(orbit.zoomTo + by, -1.6, 0.4))
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      if (free()) zoom(e.deltaY * 0.0011)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'r' || e.ctrlKey || e.metaKey || e.altKey) return
      Object.assign(orbit, { az: 0, el: 0, zoom: 0, azTo: 0, elTo: 0, zoomTo: 0 })
      clock.replay()
    }
    el.style.touchAction = 'none'
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      removeEventListener('keydown', key)
    }
  }, [gl])

  useFrame((_, delta) => {
    clock.tick(delta)
    const t = clock.t
    const ease = 1 - Math.exp(-Math.min(delta, 0.1) * 7)
    orbit.az += (orbit.azTo - orbit.az) * ease
    orbit.el += (orbit.elTo - orbit.el) * ease
    orbit.zoom += (orbit.zoomTo - orbit.zoom) * ease
    placeCamera(camera as THREE.PerspectiveCamera, path, t, aspect)

    const f = (n: number) => n.toLocaleString('en-US')
    if (hud.sentences.current)
      hud.sentences.current.textContent = `${f(countUpTo(arrivals.all, t))} / ${f(layout.count)}`
    if (hud.languages.current) hud.languages.current.textContent = f(countUpTo(arrivals.languages, t))
    if (hud.caption.current) hud.caption.current.style.opacity = String(captionOpacity(t) * THREE.MathUtils.clamp(1 + orbit.zoom * 2.5, 0, 1))
  }, -1)

  return null
}
