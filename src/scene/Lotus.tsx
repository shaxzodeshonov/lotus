import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { KIND, LEAVES, PETIOLE, POD, STEM, type Layout } from '../flower/layout'
import { petalPoint, type Petal } from '../flower/petals'
import { fragmentShader, occluderFragment, occluderVertex, vertexShader } from '../flower/shaders'
import { params } from '../params'
import type { Atlas } from '../text/atlas'
import { centerBloom, clock, petalBloom, pulseAt, smooth, swayAmount } from '../timeline'

/**
 * Segments along each phrase, so text bends around petals and stem. Both strips share the same
 * instance buffers and only one is drawn: from afar a phrase is a few pixels tall, and the
 * light strip saves half of the vertex work.
 */
const NEAR_SEGMENTS = 9
const FAR_SEGMENTS = 4
const NEAR = 3.2

export function Lotus({ atlas, layout, petals }: { atlas: Atlas; layout: Layout; petals: Petal[] }) {
  const { near, far, material, backGeometry, backMaterial } = useMemo(() => {
    const instanced = {
      aA: new THREE.InstancedBufferAttribute(layout.a, 4),
      aB: new THREE.InstancedBufferAttribute(layout.b, 4),
      aUV: new THREE.InstancedBufferAttribute(layout.uv, 4),
      aC: new THREE.InstancedBufferAttribute(layout.c, 4),
    }
    const [near, far] = [NEAR_SEGMENTS, FAR_SEGMENTS].map((segments) => {
      const strip = new THREE.PlaneGeometry(1, 1, segments, 1)
      const geometry = new THREE.InstancedBufferGeometry()
      geometry.index = strip.index
      geometry.setAttribute('position', strip.attributes.position)
      geometry.setAttribute('uv', strip.attributes.uv)
      for (const [name, attribute] of Object.entries(instanced)) geometry.setAttribute(name, attribute)
      geometry.instanceCount = layout.count
      return geometry
    })

    const material = new THREE.ShaderMaterial({
      vertexShader: vertexShader(petals.length),
      fragmentShader,
      side: THREE.DoubleSide,
      depthWrite: true,
      alphaToCoverage: true,
      uniforms: {
        uAtlas: { value: atlas.texture },
        uAtlasSize: { value: atlas.size },
        uTime: { value: 0 },
        uSway: { value: 0 },
        uPulse: { value: -9 },
        uOnly: { value: params.only ?? -1 },
        uBulge: { value: 0 },
        uPixels: { value: new Float32Array(petals.length) },
        uUp: { value: new Float32Array(petals.length) },
        uCenter: { value: 0 },
        uKey: { value: new THREE.Vector3(0, 1, 0) },
        uBloom: { value: new Float32Array(petals.length) },
        uCurl: { value: new Float32Array(petals.map((p) => p.curl)) },
        uLayer: { value: new Float32Array(petals.map((p) => p.layer)) },
        uPA: { value: petals.map((p) => new THREE.Vector4(p.azimuth, p.length, p.width, p.seed)) },
        uPB: { value: petals.map((p) => new THREE.Vector4(...p.closed, ...p.open)) },
        uPC: { value: petals.map((p) => new THREE.Vector4(p.r0, p.y0, p.cupClosed, p.cupOpen)) },
      },
    })

    // Kind, id, reference radius, length of every surface that should hide what is behind it.
    const parts = [
      ...petals.map((p, i) => [KIND.petal, i, 0, p.length]),
      [KIND.podSide, 0, POD.rTop, POD.height],
      [KIND.podTop, 0, POD.rTop, POD.rTop],
      [KIND.tube, 0, STEM.radius, STEM.length],
      [KIND.tube, 1, PETIOLE.radius, PETIOLE.length],
      [KIND.tube, 2, PETIOLE.radius, PETIOLE.length],
      ...LEAVES.map((leaf, i) => [KIND.leaf, i, leaf.radius, leaf.radius]),
    ]
    const grid = new THREE.PlaneGeometry(1, 1, 72, 24)
    const backGeometry = new THREE.InstancedBufferGeometry()
    backGeometry.index = grid.index
    backGeometry.setAttribute('position', grid.attributes.position)
    backGeometry.setAttribute('uv', grid.attributes.uv)
    backGeometry.setAttribute('aPart', new THREE.InstancedBufferAttribute(new Float32Array(parts.flat()), 4))
    backGeometry.instanceCount = parts.length
    const backMaterial = new THREE.ShaderMaterial({
      vertexShader: occluderVertex(petals.length),
      fragmentShader: occluderFragment,
      side: THREE.DoubleSide,
      alphaToCoverage: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      uniforms: {
        ...material.uniforms, // shared by reference, so both follow the same animation
        uBackground: { value: new THREE.Color('#050308') },
        uSolid: { value: 1 },
        uSlim: { value: 0 },
      },
    })
    return { near, far, material, backGeometry, backMaterial }
  }, [atlas, layout, petals])

  const mesh = useRef<THREE.Mesh>(null)
  useFrame(({ camera, gl }) => {
    const u = material.uniforms
    u.uTime.value = clock.t
    u.uPulse.value = pulseAt(clock.t)
    u.uSway.value = swayAmount(clock.t)
    u.uCenter.value = centerBloom(clock.t)
    backMaterial.uniforms.uSolid.value = smooth(2.2, 4, clock.t)
    // The key light stays up and to the right of the camera, so no angle is lit from behind.
    const e = camera.matrixWorld.elements
    const az = Math.atan2(e[8], e[10]) + 0.6
    u.uKey.value.set(Math.sin(az) * 0.6, 0.8, Math.cos(az) * 0.6)
    const pixels = (gl.domElement.height / 2) * camera.projectionMatrix.elements[5]
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    const { x, y, z } = camera.position
    const close = Math.hypot(x, y - THREE.MathUtils.clamp(y, -5.6, 0.6), z) < NEAR // distance to the plant
    if (mesh.current) mesh.current.geometry = close ? near : far
    u.uBulge.value = close ? 0.5 / NEAR_SEGMENTS : 0
    // Light strips cut across the round stem, so its occluder has to sit deeper.
    backMaterial.uniforms.uSlim.value = close ? 0 : 0.013
    petals.forEach((p, i) => {
      const b = (u.uBloom.value[i] = petalBloom(p, clock.t))
      const [x0, y0, z0] = petalPoint(p, 0, p.length * 0.3, b)
      const [x1, y1, z1] = petalPoint(p, 0, p.length * 0.8, b)
      const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize()
      // Positive bias: only turn text over once it is clearly upside down.
      u.uUp.value[i] = d.dot(up) + 0.3
      const distance = camera.position.distanceTo(d.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
      u.uPixels.value[i] = pixels / distance
    })
  })

  return (
    <>
      {/* First, so words hidden behind other petals are rejected before they are shaded. */}
      <mesh renderOrder={-1} geometry={backGeometry} material={backMaterial} frustumCulled={false} />
      <mesh ref={mesh} geometry={far} material={material} frustumCulled={false} />
    </>
  )
}
