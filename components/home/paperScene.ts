// Parts of the paper-model scene of the home page (screeningScene.ts): the renderer, a paper slab with relief and a
// layered paper side, SVG drawn into a texture, and the sun.
//
// The slab side (skirt), the relief smoothing, the map crossfade and the sun are adapted from paper-terrain by
// Alexander Chen (https://github.com/alexanderchen/paper-terrain), under the MIT License:
//
//   Copyright (c) 2026 Alexander Chen
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
//   documentation files (the "Software"), to deal in the Software without restriction, including without
//   limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
//   Software, and to permit persons to whom the Software is furnished to do so, subject to the following
//   conditions: The above copyright notice and this permission notice shall be included in all copies or
//   substantial portions of the Software.
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
//   TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
//   THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
//   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
//   DEALINGS IN THE SOFTWARE.

import * as THREE from 'three'

// Knobs, tuned by eye.
export const SUN_INTENSITY = 2.4
export const SKY_INTENSITY = 1.5
const EDGE_SHEETS = 9 // paper sheets drawn on a slab side

export interface Relief {
  cols: number
  rows: number
  h: number[] // m, row 0 at the top
}

export const isPhone = () => window.matchMedia('(max-width: 1023px)').matches

/** Throws when the browser has no WebGL or only a slow (software) one: the caller then shows its still. */
export function createRenderer(canvas: HTMLCanvasElement) {
  const phone = isPhone()
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    failIfMajorPerformanceCaveat: true,
    powerPreference: 'high-performance',
  })
  // Some software WebGL (headless Chrome, Mesa llvmpipe) does not report the caveat: check the renderer name too.
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  if (info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) {
    renderer.dispose()
    throw new Error('Software WebGL')
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2))
  renderer.shadowMap.enabled = !phone
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor(0x000000, 0)
  return renderer
}

/**
 * A w x h plane in pane units (x right, y up, centred), raised by the relief: z = (height - lowest) * zPerM.
 * Two smoothing passes remove the steps of whole-metre heights.
 */
export function reliefGeometry(relief: Relief, w: number, h: number, zPerM: number) {
  const { cols, rows } = relief
  const geo = new THREE.PlaneGeometry(w, h, cols - 1, rows - 1)
  let dem = Float32Array.from(relief.h)
  for (let pass = 0; pass < 2; pass++) {
    const sm = Float32Array.from(dem)
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i
        sm[k] = (dem[k] * 4 + dem[k - cols] + dem[k + cols] + dem[k - 1] + dem[k + 1]) / 8
      }
    dem = sm
  }
  let minM = Infinity
  for (const v of dem) minM = Math.min(minM, v)
  const pos = geo.attributes.position
  for (let k = 0; k < pos.count; k++) pos.setZ(k, (dem[k] - minM) * zPerM)
  geo.computeVertexNormals()
  return { geo, cols, rows }
}

/** The closed side wall from the plane's edge down to zBottom (paper-terrain buildSkirtGeo, z up). */
export function skirtGeometry(geo: THREE.BufferGeometry, cols: number, rows: number, zBottom: number) {
  const p = geo.attributes.position
  const verts: number[] = []
  const uvs: number[] = []
  const side = (indices: number[]) => {
    const n = indices.length - 1
    for (let k = 0; k < n; k++) {
      const a = indices[k]
      const b = indices[k + 1]
      const [ax, ay, az] = [p.getX(a), p.getY(a), p.getZ(a)]
      const [bx, by, bz] = [p.getX(b), p.getY(b), p.getZ(b)]
      const u0 = k / n
      const u1 = (k + 1) / n
      verts.push(ax, ay, az, ax, ay, zBottom, bx, by, bz, bx, by, bz, ax, ay, zBottom, bx, by, zBottom)
      uvs.push(u0, 1, u0, 0, u1, 1, u1, 1, u0, 0, u1, 0)
    }
  }
  const top: number[] = []
  const bottom: number[] = []
  const left: number[] = []
  const right: number[] = []
  for (let i = 0; i < cols; i++) {
    top.push(cols - 1 - i)
    bottom.push((rows - 1) * cols + i)
  }
  for (let j = 0; j < rows; j++) {
    left.push(j * cols)
    right.push((rows - 1 - j) * cols + cols - 1)
  }
  side(bottom)
  side(right)
  side(top)
  side(left)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.computeVertexNormals()
  return g
}

/** The slab side: stacked paper sheets in the slab colour, with a lit rim at the top edge. */
export function edgeMaterial(colour: string, rim: string) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = colour
  g.fillRect(0, 0, 64, 128)
  for (let i = 0; i < EDGE_SHEETS; i++) {
    const y = (i / EDGE_SHEETS) * 128
    g.fillStyle = i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.05)'
    g.fillRect(0, y, 64, 128 / EDGE_SHEETS)
    g.fillStyle = 'rgba(0,0,0,0.22)'
    g.fillRect(0, y, 64, 1)
  }
  g.fillStyle = rim
  g.fillRect(0, 0, 64, 5)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace // flipY (default): v = 1, the top edge of the side, is canvas row 0, the rim
  return new THREE.MeshLambertMaterial({ map: tex })
}

/** The slab top: a map texture, and an optional second map that crossfades in with uniforms.mix (paper-terrain's
 * era crossfade). */
export function topMaterial(map: THREE.Texture, opts: { mapB?: THREE.Texture } = {}) {
  const uniforms = {
    uMapB: { value: opts.mapB ?? map },
    uMix: { value: 0 },
  }
  const mat = new THREE.MeshLambertMaterial({ map }) // matte: a specular sheen greys the dark colours
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSlabUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSlabUv = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSlabUv;\nuniform sampler2D uMapB; uniform float uMix;')
      .replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(map, vSlabUv), texture2D(uMapB, vSlabUv), uMix);')
  }
  return { mat, uniforms }
}

/** A slab: the top (relief or flat) and its paper side, from z = top down to z = -thickness. */
export function slab(geo: { geo: THREE.PlaneGeometry; cols: number; rows: number }, top: THREE.Material, side: THREE.Material, thickness: number) {
  const group = new THREE.Group()
  const topMesh = new THREE.Mesh(geo.geo, top)
  const sideMesh = new THREE.Mesh(skirtGeometry(geo.geo, geo.cols, geo.rows, -thickness), side)
  for (const m of [topMesh, sideMesh]) {
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
  }
  return group
}

/** Draws SVG markup (w x h units, no text) into a texture `px` wide. */
export async function svgTexture(svg: string, w: number, h: number, px: number) {
  const scale = px / w
  const c = document.createElement('canvas')
  c.width = Math.round(w * scale)
  c.height = Math.round(h * scale)
  const g = c.getContext('2d')!
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${c.width}" height="${c.height}">${svg}</svg>`,
  )}`
  await img.decode()
  g.drawImage(img, 0, 0, c.width, c.height)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 16 // three.js lowers it to the most the GPU allows
  return tex
}

/** Sun from the upper left with a soft shadow over a box of `size` units, plus sky light. Returns the sun. */
export function addLights(parent: THREE.Object3D, size: number, phone: boolean) {
  const sun = new THREE.DirectionalLight('#F4F8FC', SUN_INTENSITY)
  sun.position.set(-0.55 * size, 0.45 * size, 1.1 * size)
  sun.castShadow = !phone
  sun.shadow.mapSize.set(2048, 2048)
  const cam = sun.shadow.camera
  cam.left = cam.bottom = -size * 0.8
  cam.right = cam.top = size * 0.8
  cam.near = 1
  cam.far = size * 4
  sun.shadow.bias = -0.002
  sun.shadow.normalBias = 0.5
  sun.shadow.radius = 4
  parent.add(sun, sun.target)
  parent.add(new THREE.HemisphereLight('#E8F0F7', '#1A2433', SKY_INTENSITY))
  return sun
}

/** A point in an object's space, in px from the top left of the canvas. */
export function toScreen(obj: THREE.Object3D, x: number, y: number, z: number, camera: THREE.Camera, canvas: HTMLCanvasElement) {
  const v = obj.localToWorld(new THREE.Vector3(x, y, z)).project(camera)
  return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight }
}

export { THREE }
