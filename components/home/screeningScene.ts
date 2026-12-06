// "How it works" as a WebGL paper model of central Arequipa (loaded by ScreeningGrid.tsx only when it animates).
// The 3 steps stay as in the SVG map: Ask draws the study area and the grid; Analyze hatches the excluded cells and
// raises the scored cells as bars; Act raises the top candidates and lowers the rest. The camera moves to a new
// view at each step. The scene draws only while something moves.

import type { ScreeningMapData } from '@/lib/geo/screeningMap'
import {
  THREE,
  addLights,
  createRenderer,
  edgeMaterial,
  isPhone,
  reliefGeometry,
  slab,
  svgTexture,
  toScreen,
  topMaterial,
  type Relief,
} from './paperScene'

type Phase = 0 | 1 | 2
const RAMP = ['#1F3347', '#2A4F66', '#3B7190', '#5C95B3', '#8FBDD3', '#CFE6F0']
const scoreColour = (score: number) => RAMP[Math.min(RAMP.length - 1, Math.floor(score * RAMP.length))]
const EXAGGERATION = 1.5 // relief height over true scale (knob)
const THICK = 14
const BAR_PX = 36 // bar height of score 1, px
const TOP_PX = 26 // extra height of a top candidate
const STEP_MS = 500
const CAMERA_MS = 900
const BAR_SIDE = 0.62 // bar width, share of the cell
// Camera per step: angle from straight down and turn, in degrees; distance, share of the distance that fits the map.
const VIEWS: Record<Phase, { polar: number; azimuth: number; dist: number }> = {
  0: { polar: 16, azimuth: 0, dist: 1.18 },
  1: { polar: 42, azimuth: -16, dist: 1.34 },
  2: { polar: 50, azimuth: 12, dist: 1.3 },
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export async function mountScreening(
  canvas: HTMLCanvasElement,
  data: ScreeningMapData,
  onPoints: (points: Record<string, { x: number; y: number }>) => void,
) {
  const renderer = createRenderer(canvas)
  const phone = isPhone()
  const { width: w, height: h } = data
  const X = (x: number) => x - w / 2
  const Y = (y: number) => h / 2 - y
  const texPx = phone ? 1024 : 2048
  // Ground heights every 5 px of the map (public/data/arequipa-relief.json, see its source field).
  const relief: Relief = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/arequipa-relief.json`).then((r) => {
    if (!r.ok) throw new Error('Relief data unavailable')
    return r.json()
  })

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, w / h, 10, 6000)
  camera.up.set(0, 0, 1)
  const world = new THREE.Group()
  scene.add(world)
  addLights(world, Math.max(w, h), phone)

  // The map: step 0 (study area and grid) crossfades to steps 1-2 (exclusions and centre radius).
  const cellsSvg = (stroke: number) =>
    data.cells
      .map((c) => `<rect x="${c.x + 1.5}" y="${c.y + 1.5}" width="${c.size - 3}" height="${c.size - 3}" rx="3" fill="none" stroke="#7FB3CC" stroke-opacity="${stroke}" stroke-width=".8"/>`)
      .join('')
  const basemap =
    `<rect width="${w}" height="${h}" fill="#0C1320"/>` +
    `<path d="${data.minorRoads}" stroke="#E6ECF2" stroke-opacity=".17" stroke-width=".8" fill="none" stroke-linejoin="round"/>` +
    `<path d="${data.majorRoads}" stroke="#E6ECF2" stroke-opacity=".42" stroke-width="1.6" fill="none" stroke-linejoin="round"/>` +
    `<path d="${data.river}" stroke="#4F8FB0" stroke-opacity=".9" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
  const scaleBar =
    `<g transform="translate(18 ${h - 30})"><rect x="-4" y="-16" width="${data.scaleBar.px + 52}" height="26" rx="6" fill="#0F1623" fill-opacity=".85"/>` +
    `<path d="M4 0H${data.scaleBar.px + 4}M4 -4V4M${data.scaleBar.px + 4} -4V4" stroke="#E6ECF2" stroke-opacity=".8" stroke-width="1.5"/></g>`
  const boundary = (opacity: number) =>
    `<path d="${data.boundary}" fill="none" stroke="#7FB3CC" stroke-width="1.6" stroke-dasharray="6 5" stroke-opacity="${opacity}"/>`
  const hatch =
    `<defs><pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#141C2A"/>` +
    `<line x1="0" y1="0" x2="0" y2="6" stroke="#E6ECF2" stroke-opacity=".28" stroke-width="1.2"/></pattern></defs>` +
    data.cells
      .filter((c) => c.excluded)
      .map((c) => `<rect x="${c.x + 1.5}" y="${c.y + 1.5}" width="${c.size - 3}" height="${c.size - 3}" rx="3" fill="url(#h)" fill-opacity=".9"/>`)
      .join('')
  const centreRing = `<circle cx="${data.centre.x}" cy="${data.centre.y}" r="${data.centre.r}" fill="none" stroke="#E6ECF2" stroke-opacity=".55" stroke-dasharray="3 4"/>`
  const pxPerM = data.scaleBar.px / (data.scaleBar.km * 1000)
  const zPerM = pxPerM * EXAGGERATION
  const rel = reliefGeometry(relief, w, h, zPerM)
  // The text of the map is HTML over the canvas (ScreeningGrid), at the points that onPoints gives: in a texture
  // seen at an angle it is not sharp.
  const [texA, texB] = await Promise.all([
    svgTexture(basemap + cellsSvg(0.28) + boundary(0.95) + scaleBar, w, h, texPx),
    svgTexture(basemap + hatch + cellsSvg(0.1) + boundary(0.55) + centreRing + scaleBar, w, h, texPx),
  ])
  const top = topMaterial(texA, { mapB: texB })
  world.add(slab(rel, top.mat, edgeMaterial('#1A2433', 'rgba(127,179,204,.4)'), THICK))

  // Ground height under a point of the map, from the relief geometry.
  const pos = rel.geo.attributes.position
  const groundAt = (x: number, y: number) => {
    const col = Math.round((x / w) * (rel.cols - 1))
    const row = Math.round((y / h) * (rel.rows - 1))
    return pos.getZ(Math.min(rel.rows - 1, row) * rel.cols + Math.min(rel.cols - 1, col))
  }

  // Bars for the cells that are not excluded: one draw call.
  const cells = data.cells.filter((c) => !c.excluded)
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshLambertMaterial(), cells.length)
  bars.castShadow = bars.receiveShadow = true
  world.add(bars)
  const base = cells.map((c) => groundAt(c.x + c.size / 2, c.y + c.size / 2))
  const target = (c: (typeof cells)[number], phase: Phase) => {
    if (phase === 0) return { z: 0, colour: new THREE.Color(RAMP[0]) }
    const z = 4 + c.score * BAR_PX
    if (phase === 1) return { z, colour: new THREE.Color(scoreColour(c.score)) }
    // Act: the top candidates rise, the rest sink away.
    return c.rank !== null ? { z: z + TOP_PX, colour: new THREE.Color('#F4F8FB') } : { z: 0, colour: new THREE.Color(scoreColour(c.score)) }
  }
  // Each bar tweens from its shown state to the state of the phase.
  const now = cells.map((c) => target(c, 0))
  let from = now.map((s) => ({ z: s.z, colour: s.colour.clone() }))
  let to = now
  let barStart = 0
  let delays = cells.map(() => 0)
  const m = new THREE.Matrix4()
  const setBars = (t: number) => {
    let moving = false
    cells.forEach((c, k) => {
      const f = Math.min(1, Math.max(0, (t - barStart - delays[k]) / STEP_MS))
      if (f < 1) moving = true
      const e = ease(f)
      const z = from[k].z + (to[k].z - from[k].z) * e
      now[k] = { z, colour: from[k].colour.clone().lerp(to[k].colour, e) }
      // A bar with no height is not drawn: on the relief it would flicker against the ground.
      const side = z < 0.3 ? 0 : c.size * BAR_SIDE
      m.makeScale(side, side, z).setPosition(X(c.x + c.size / 2), Y(c.y + c.size / 2), base[k])
      bars.setMatrixAt(k, m)
      bars.setColorAt(k, now[k].colour)
    })
    bars.instanceMatrix.needsUpdate = true
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true
    return moving
  }

  // Camera: fits the map width at each view, and tweens between views.
  const fit = w / 2 / Math.tan(((camera.fov / 2) * Math.PI) / 180) / camera.aspect
  let view = { ...VIEWS[0] }
  let viewFrom = view
  let viewTo = view
  let camStart = 0
  const placeCamera = (v: { polar: number; azimuth: number; dist: number }) => {
    const dist = fit * v.dist
    const p = (v.polar * Math.PI) / 180
    const a = (v.azimuth * Math.PI) / 180
    camera.position.set(Math.sin(p) * Math.sin(a) * dist, -Math.sin(p) * Math.cos(a) * dist, Math.cos(p) * dist)
    camera.lookAt(0, 0, 0)
  }
  let mixFrom = 0
  let mixTo = 0

  const ranked = cells.map((c, k) => ({ c, k })).filter(({ c }) => c.rank !== null)
  const onMap = (x: number, y: number) => toScreen(world, X(x), Y(y), groundAt(x, y), camera, canvas)
  const draw = () => {
    renderer.render(scene, camera)
    const points: Record<string, { x: number; y: number }> = {
      river: onMap(data.riverLabel.x + 10, data.riverLabel.y),
      centre: onMap(data.centre.x, data.centre.y - data.centre.r - 8),
      km: onMap(18 + data.scaleBar.px + 12, h - 30),
    }
    for (const { c, k } of ranked)
      points[`rank${c.rank}`] = toScreen(world, X(c.x + c.size / 2), Y(c.y + c.size / 2), base[k] + now[k].z, camera, canvas)
    onPoints(points)
  }
  let frame = 0
  const tick = (t: number) => {
    const moving = setBars(t)
    const f = Math.min(1, (t - camStart) / CAMERA_MS)
    const e = ease(f)
    view = {
      polar: viewFrom.polar + (viewTo.polar - viewFrom.polar) * e,
      azimuth: viewFrom.azimuth + (viewTo.azimuth - viewFrom.azimuth) * e,
      dist: viewFrom.dist + (viewTo.dist - viewFrom.dist) * e,
    }
    placeCamera(view)
    top.uniforms.uMix.value = mixFrom + (mixTo - mixFrom) * Math.min(1, f * 1.8)
    draw()
    frame = moving || f < 1 ? requestAnimationFrame(tick) : 0
  }
  const animate = () => {
    if (!frame) frame = requestAnimationFrame(tick)
  }

  const resize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    camera.updateProjectionMatrix()
    placeCamera(view)
    draw()
  }
  // Compile the shaders off the main thread (where the browser can), not on a scroll frame.
  await renderer.compileAsync(scene, camera)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  setBars(0)
  resize()

  return {
    setPhase: (phase: Phase) => {
      const t = performance.now()
      from = now.map((s) => ({ z: s.z, colour: s.colour.clone() }))
      to = cells.map((c) => target(c, phase))
      delays = cells.map((c) => (phase === 1 ? Math.round(c.score * 450) : 0))
      barStart = t
      viewFrom = view
      viewTo = VIEWS[phase]
      camStart = t
      mixFrom = top.uniforms.uMix.value
      mixTo = phase === 0 ? 0 : 1
      animate()
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        mesh.geometry?.dispose()
        for (const mat of ([] as THREE.Material[]).concat(mesh.material ?? [])) {
          ;(mat as THREE.MeshLambertMaterial).map?.dispose()
          mat.dispose()
        }
      })
      top.uniforms.uMapB.value.dispose()
      renderer.dispose()
    },
  }
}

export type ScreeningScene = Awaited<ReturnType<typeof mountScreening>>
