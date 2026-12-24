import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { rng } from '../flower/petals'
import { clock } from '../timeline'

const COUNT = 140

/** A few faint drifting particles. */
export function Dust() {
  const { geometry, material } = useMemo(() => {
    const rand = rng(5)
    const position = new Float32Array(COUNT * 3)
    const seed = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      const a = rand() * Math.PI * 2
      const r = 1.2 + 4.8 * Math.sqrt(rand())
      position.set([Math.sin(a) * r, rand() * 9 - 5.5, Math.cos(a) * r], i * 3)
      seed[i] = rand()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime, uScale; varying float vA;
        void main() {
          vec3 p = position;
          float k = seed * 6.283;
          p += vec3(sin(uTime * .16 + k * 3.), mod(uTime * (.05 + .05 * seed) + k, 2.) - 1., cos(uTime * .13 + k * 5.)) * .5;
          float wrap = mod(uTime * (.05 + .05 * seed) + k, 2.) * .5;
          vec4 m = viewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * m;
          float px = uScale * (.010 + .014 * seed) / -m.z;
          gl_PointSize = clamp(px, 1.5, uScale * .006);
          vA = (.10 + .16 * seed) * sin(wrap * 3.1416) * (.6 + .4 * sin(uTime * .7 + k * 9.)) * smoothstep(.4, 1.6, -m.z) * smoothstep(0., 2., uTime);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(vec3(1., .78, .74) * vA * smoothstep(1., 0., d), 1.);
        }`,
    })
    return { geometry, material }
  }, [])
  const gl = useThree((s) => s.gl)
  useFrame(({ camera }) => {
    material.uniforms.uTime.value = clock.t
    const h = gl.getDrawingBufferSize(new THREE.Vector2()).y
    material.uniforms.uScale.value = (h / 2) * camera.projectionMatrix.elements[5]
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}
