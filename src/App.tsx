import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { FOV } from './camera'
import { phrases } from './data/phrases'
import { buildLayout } from './flower/layout'
import { makePetals } from './flower/petals'
import { INSTANCES, params } from './params'
import { Director } from './scene/Director'
import { Dust } from './scene/Dust'
import { Lotus } from './scene/Lotus'
import { buildAtlas, type Atlas } from './text/atlas'
import { clock } from './timeline'

declare global {
  interface Window {
    __ready?: boolean
  }
}

/** Stable reference: a new array on re-render would undo `Quality`. */
const DPR: [number, number] = [1, 2]

/** Tells the screenshot script that the scene has settled. */
function Ready() {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 4) window.__ready = true
  })
  return null
}

/** Lowers the resolution in small steps when the GPU cannot hold 60 fps. Never raises it above the cap. */
function Quality() {
  const setDpr = useThree((s) => s.setDpr)
  const times = useRef<number[]>([])
  useFrame(({ viewport }, delta) => {
    if (clock.frozen) return
    times.current.push(delta)
    if (times.current.length < 45) return
    const median = times.current.sort((a, b) => a - b)[22]
    times.current = []
    if (median > 0.0195 && viewport.dpr > 0.75) setDpr(Math.max(0.75, viewport.dpr * 0.88))
  })
  return null
}

export function App() {
  const [gl, setGl] = useState<THREE.WebGLRenderer>()
  const [atlas, setAtlas] = useState<Atlas>()
  const sentences = useRef<HTMLSpanElement>(null)
  const languages = useRef<HTMLSpanElement>(null)
  const caption = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (gl) buildAtlas(phrases, gl.capabilities.getMaxAnisotropy()).then(setAtlas, console.error)
  }, [gl])

  const petals = useMemo(makePetals, [])
  const layout = useMemo(() => atlas && buildLayout(atlas.entries, petals, INSTANCES), [atlas, petals])

  return (
    <>
      <Canvas
        flat
        dpr={DPR}
        gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }}
        camera={{ fov: FOV, near: 0.1, far: 60 }}
        onCreated={(s) => setGl(s.gl)}
      >
        <color attach="background" args={['#050308']} />
        {atlas && params.atlas && (
          <mesh>
            <planeGeometry args={[4, 4]} />
            <meshBasicMaterial map={atlas.texture} />
          </mesh>
        )}
        {atlas && layout && (
          <>
            <Director layout={layout} hud={{ sentences, languages, caption }} />
            {!params.atlas && <Lotus atlas={atlas} layout={layout} petals={petals} />}
            <Dust />
            <EffectComposer multisampling={4}>
              <Bloom mipmapBlur intensity={0.32} luminanceThreshold={0.55} luminanceSmoothing={0.3} radius={0.6} />
            </EffectComposer>
            <Quality />
            <Ready />
          </>
        )}
      </Canvas>
      <div className="hud" style={{ opacity: layout ? 1 : 0 }}>
        <div>
          <b>sentences</b> <span ref={sentences} />
        </div>
        <div>
          <b>languages</b> <span ref={languages} />
        </div>
      </div>
      <p className="caption" ref={caption}>
        Said a hundred ways, it blooms the same.
      </p>
    </>
  )
}
