// Every status LED in a model is one point in a single THREE.Points draw call.
// Blinking is done on the GPU from per-LED (mode, rate, phase, birth), so there
// is no per-frame CPU work or allocation no matter how many LEDs there are.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sharedPxScale, sharedTime } from './shared'

export type Rgb = readonly [number, number, number]
const lin = (hex: string): Rgb => {
  const c = new THREE.Color(hex)
  return [c.r, c.g, c.b]
}
export const LED = {
  green: lin('#3dff7a'),
  amber: lin('#ffae2a'),
  blue: lin('#3d9bff'),
  red: lin('#ff4040'),
  white: lin('#dfeeff'),
}

/** 0 steady, 1 square blink, 2 random disk/network activity, 3 heartbeat pulse */
export type LedMode = 0 | 1 | 2 | 3

export class LedBuffers {
  pos: Float32Array
  col: Float32Array
  blink: Float32Array
  count = 0
  cap: number
  constructor(cap: number) {
    this.cap = cap
    this.pos = new Float32Array(cap * 3)
    this.col = new Float32Array(cap * 3)
    this.blink = new Float32Array(cap * 4)
  }
  add(x: number, y: number, z: number, c: Rgb, mode: LedMode, rate: number, phase: number, birth = -1e4) {
    if (this.count >= this.cap) return
    const i = this.count++
    this.pos[i * 3] = x
    this.pos[i * 3 + 1] = y
    this.pos[i * 3 + 2] = z
    this.col[i * 3] = c[0]
    this.col[i * 3 + 1] = c[1]
    this.col[i * 3 + 2] = c[2]
    this.blink[i * 4] = mode
    this.blink[i * 4 + 1] = rate
    this.blink[i * 4 + 2] = phase
    this.blink[i * 4 + 3] = birth
  }
}

const sharedDpr = { value: 1 }

const vertex = /* glsl */ `
uniform float uTime;
uniform float uPx;
uniform float uDpr;
uniform float uSize;
uniform float uMinPx;
attribute vec3 aColor;
attribute vec4 aBlink;
varying vec3 vColor;
varying float vOn;
#include <fog_pars_vertex>
float hash11(float n) { return fract(sin(n) * 43758.5453123); }
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float t = uTime * aBlink.y + aBlink.z;
  float on = 1.0;
  if (aBlink.x > 2.5) {
    float f = fract(t);
    on = 0.2 + 0.8 * exp(-f * 7.0);
  } else if (aBlink.x > 1.5) {
    on = mix(0.08, 1.0, step(0.42, hash11(floor(t) * 1.37 + aBlink.z * 91.7)));
  } else if (aBlink.x > 0.5) {
    on = mix(0.08, 1.0, step(0.5, fract(t)));
  }
  float born = smoothstep(aBlink.w, aBlink.w + 0.35, uTime);
  float px = uSize * uPx / max(-mvPosition.z, 1e-4);
  float minPx = uMinPx * uDpr;
  gl_PointSize = max(px, minPx);
  vOn = on * born * clamp(px / minPx, 0.55, 1.0);
  vColor = aColor;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`

const fragment = /* glsl */ `
uniform float uIntensity;
varying vec3 vColor;
varying float vOn;
#include <fog_pars_fragment>
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float core = 1.0 - smoothstep(0.0, 0.5, d);
  float halo = (1.0 - d) * (1.0 - d);
  vec3 col = vColor * (core * 1.5 + halo * 0.55) * vOn * uIntensity;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col *= 1.0 - fogFactor;
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`

export function makeLedMaterial(sizeMeters: number, minPx: number, intensity: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: sharedTime,
      uPx: sharedPxScale,
      uDpr: sharedDpr,
      uSize: { value: sizeMeters },
      uMinPx: { value: minPx },
      uIntensity: { value: intensity },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  })
}

/** Writes the shared clock / pixel-scale uniforms. Cheap, safe to mount many times */
export function useSharedUniforms() {
  useFrame((state) => {
    sharedTime.value = state.clock.elapsedTime
    const cam = state.camera as THREE.PerspectiveCamera
    const fov = cam.isPerspectiveCamera ? cam.fov : 35
    sharedDpr.value = state.viewport.dpr
    sharedPxScale.value = (state.size.height * state.viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2))
  })
}

export function ledGeometry(leds: LedBuffers) {
  const g = new THREE.BufferGeometry()
  const n = leds.count
  g.setAttribute('position', new THREE.BufferAttribute(leds.pos.subarray(0, n * 3), 3))
  g.setAttribute('aColor', new THREE.BufferAttribute(leds.col.subarray(0, n * 3), 3))
  g.setAttribute('aBlink', new THREE.BufferAttribute(leds.blink.subarray(0, n * 4), 4))
  g.computeBoundingSphere()
  return g
}

export function LedField({
  leds,
  size = 0.0045,
  minPx = 1.6,
  intensity = 2.2,
}: {
  leds: LedBuffers
  size?: number
  minPx?: number
  intensity?: number
}) {
  useSharedUniforms()
  const geometry = useMemo(() => ledGeometry(leds), [leds])
  const material = useMemo(() => makeLedMaterial(size, minPx, intensity), [size, minPx, intensity])
  useDisposable(geometry)
  useDisposable(material)
  if (leds.count === 0) return null
  return <points geometry={geometry} material={material} renderOrder={5} />
}

export function useDisposable(obj: { dispose: () => void } | null | undefined) {
  useEffect(() => () => obj?.dispose(), [obj])
}
