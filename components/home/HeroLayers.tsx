'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion'
import { useLanguage } from '@/lib/i18n/context'

// The hero's isometric stack of map layers for a parcel in Hinwil, Switzerland: search area, infrastructure and
// roads, road noise by day, homes, and the homes above 60 dB by day. At the top of the page it is a top-down 2D view
// of the search area and the parcel, centred on the headline block; while the hero is pinned (HomePage) the page
// scroll tilts it into the isometric view and lifts the layers apart. On phones the map pins after the headline;
// reduced motion keeps the finished still. Data: public/data/hinwil-road-noise.json (see data/hinwil-road-noise.md).

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

/** Scroll distance, in px, over which the hero stays pinned (HomePage) while the stack explodes. */
export const HERO_SCROLL = 900

const RX = 58 // tilt
const RZ = -40 // turn
const GAP = 125 // between layers, px
const MIDDLE = 2 // the stack spreads around its middle layer
const S_BASE = 0.33 // 3D scale for a 768 x 740 px stage
// Panes are drawn at U of their size and scaled by S / U: a pane drawn at 800 px and shrunk by the 3D transform is
// shrunk on the GPU without smoothing, and thin lines and small text break up.
const U = 0.55
const ZOOM0 = 1.9 // zoom of the top-down view
const CX = 66 // final centre, % of the stage width (room for the labels on the left)
const CX0 = 50 // top-down centre
const CY = 47 // final centre, % of the stage height
const LABEL_PX = 58
const LINE = 6 // dashed search line, pane units
const THICK = 16 // pane thickness, px
const STEP = 1.5 // side step of the 3D objects, px
const NOISE_MIN = 45 // dB: quieter cells are not drawn
const NOISE_PX = 0.6 // bar height per dB above NOISE_MIN
const FLOOR_PX = 3
const BUILDING_PX = 8
const RESULT_PX = 17
const MARKER_PX = 150 // marker line, at scale 1

const RAMP = ['#1F3347', '#2A4F66', '#3B7190', '#5C95B3', '#8FBDD3', '#CFE6F0']
const INK = '#E6ECF2'
const ACCENT = '#7FB3CC'
const AMBER = '#F2A93B'
const CANVAS = '#0F1623'
const SLAB = '#223349'

interface StackData {
  width: number
  height: number
  limitDb: number
  search: string
  searchDraw: string
  parcel: string
  radius: { from: [number, number]; to: [number, number] }
  roads: { minor: string; major: string; rail: string }
  buildings: string
  noise: [number, number, number, number][] // x, y, size, dB
  homes: [number, number, number, number][] // x, y, floors, dB
}

// A 3D object on a pane: an SVG shape raised by h px. Its sides are copies of the shape every STEP px, darker at
// the base; its lit top sits at h.
interface Solid {
  tag: 'rect' | 'circle' | 'path'
  attrs: Record<string, string | number>
  colour: string
  h: number
  top?: Record<string, string | number>
  edge?: string
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * f))).join(',')})`
}

const noiseColour = (db: number) => RAMP[[45, 50, 55, 60, 65].filter((s) => db >= s).length]

function shape(s: Solid, key: number, extra: Record<string, string | number>) {
  const props = { ...s.attrs, ...extra }
  if (s.tag === 'rect') return <rect key={key} {...props} />
  if (s.tag === 'circle') return <circle key={key} {...props} />
  return <path key={key} {...props} />
}

// A flat plane of the scene at a height: a pane, the sides and tops of 3D objects, or the marker probes.
function Plane({ i, z, w, h, children }: { i: number; z: number; w: number; h: number; children: ReactNode }) {
  return (
    <div
      data-i={i}
      data-z={z}
      className="absolute left-0 top-0"
      style={{ width: w * U, height: h * U, transformStyle: 'preserve-3d' }}
    >
      {children}
    </div>
  )
}

function solids(i: number, items: Solid[], w: number, h: number) {
  const its = items.filter((t) => t.h > 0).map((t) => ({ ...t, h: Math.max(STEP, Math.round(t.h / STEP) * STEP) }))
  const max = Math.max(0, ...its.map((t) => t.h))
  const svg = (children: ReactNode) => (
    <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 w-full h-full overflow-visible">
      {children}
    </svg>
  )
  const planes: ReactNode[] = []
  for (let k = 1; k * STEP < max; k += 1) {
    const z = k * STEP
    planes.push(
      <Plane key={`s${i}-${k}`} i={i} z={z} w={w} h={h}>
        {svg(
          its
            .filter((t) => t.h > z)
            .map((t, n) =>
              shape(t, n, {
                fill: shade(t.colour, 0.45 + 0.3 * (z / t.h)),
                ...(t.edge && k === 1 ? { stroke: t.edge, strokeWidth: 1.5 } : {}),
              }),
            ),
        )}
      </Plane>,
    )
  }
  for (const top of [...new Set(its.map((t) => t.h))]) {
    planes.push(
      <Plane key={`t${i}-${top}`} i={i} z={top} w={w} h={h}>
        {svg(its.filter((t) => t.h === top).map((t, n) => shape(t, n, { fill: t.colour, ...(t.top ?? {}) })))}
      </Plane>,
    )
  }
  return planes
}

// The pane's side, as hard shadows in its own plane: a thickness t along the normal shows on screen as a shift of
// t * tan(rx) along (sin rz, cos rz). Extra 3D planes for it broke Chrome's depth sorting. tk: 0 top-down, 1 tilted.
// Set on the 5 panes only: an inherited CSS variable made Chrome restyle all ~7,000 SVG nodes on each change.
const paneSide = (tk: number) => {
  const k = Math.tan((RX * Math.PI) / 180) * THICK * U * tk
  const ux = Math.sin((RZ * Math.PI) / 180)
  const uy = Math.cos((RZ * Math.PI) / 180)
  const at = (f: number) => `${(ux * k * f).toFixed(2)}px ${(uy * k * f).toFixed(2)}px 0 0`
  const n = 16
  return [
    ...Array.from({ length: n - 1 }, (_, j) => `${at((j + 1) / n)} ${SLAB}`),
    `${at(1)} rgba(127,179,204,.45)`,
    '0 18px 50px rgba(0,0,0,.45)',
  ].join(',')
}

function Pane({ i, label, d, base = false, children }: { i: number; label: string; d: StackData; base?: boolean; children: ReactNode }) {
  return (
    <Plane i={i} z={0} w={d.width} h={d.height}>
      <div
        data-pane
        className={`absolute inset-0 overflow-hidden ${base ? 'bg-contour' : ''}`}
        style={{
          borderRadius: 18 * U,
          border: '2px solid rgba(127,179,204,.30)',
          background: base ? undefined : '#151F2F',
          boxShadow: paneSide(0),
        }}
      >
        <svg viewBox={`0 0 ${d.width} ${d.height}`} className="absolute inset-0 w-full h-full">
          {children}
        </svg>
      </div>
      <div
        data-label
        className="absolute flex flex-row-reverse items-center gap-4 whitespace-nowrap pointer-events-none"
        style={{ top: '6%', right: `calc(100% + ${24 * U}px)`, transform: `scale(${U})`, transformOrigin: '100% 50%' }}
      >
        <span className="block h-[3px] w-12 bg-accent/70" aria-hidden />
        <span className="font-mono font-medium text-ink/90" style={{ fontSize: LABEL_PX }}>
          {label}
        </span>
      </div>
    </Plane>
  )
}

const dashed = (d: string) => (
  <path
    d={d}
    fill="none"
    stroke={ACCENT}
    strokeWidth={LINE}
    strokeDasharray={`${LINE * 3.4} ${LINE * 2.6}`}
    strokeOpacity={0.95}
  />
)

function Stack({ d, labels, top }: { d: StackData; labels: string[]; top: StackData['homes'] }) {
  const { width: w, height: h } = d
  const bound = dashed(d.searchDraw)
  const clip = 'hero-search-clip'

  // The 1 km dimension on the lowest layer: from the parcel edge to the dashed line (drawn, not measured).
  const [x0, y0] = d.radius.from
  const [x1, y1] = d.radius.to
  const len = Math.hypot(x1 - x0, y1 - y0)
  const nx = -(y1 - y0) / len
  const ny = (x1 - x0) / len
  const tick = (x: number, y: number) => (
    <path d={`M${x - nx * 9},${y - ny * 9}L${x + nx * 9},${y + ny * 9}`} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
  )
  const lx = x0 + (x1 - x0) * 0.6 - nx * 16
  const ly = y0 + (y1 - y0) * 0.6 - ny * 16

  const loud = d.homes.filter((home) => home[3] > d.limitDb)
  return (
    <>
      <Pane i={0} label={labels[0]} d={d} base>
        {bound}
        <path d={d.parcel} fill={ACCENT} fillOpacity={0.45} stroke={ACCENT} strokeWidth={3} strokeLinejoin="round" />
        <path d={`M${x0},${y0}L${x1},${y1}`} stroke={INK} strokeWidth={2.5} />
        {tick(x0, y0)}
        {tick(x1, y1)}
        <circle cx={x0} cy={y0} r={5} fill={INK} />
        {/* turned by -rz on the pane, so it reads level on the screen */}
        <text
          x={lx}
          y={ly}
          transform={`rotate(${-RZ} ${lx} ${ly})`}
          dominantBaseline="middle"
          fontSize={34}
          fontWeight={500}
          fill={INK}
          style={{ fontFamily: 'var(--font-mono), ui-monospace, monospace' }}
        >
          1 km
        </text>
      </Pane>

      <Pane i={1} label={labels[1]} d={d}>
        {bound}
        <defs>
          <clipPath id={clip}>
            <path d={d.search} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          <path d={d.roads.minor} fill="none" stroke={INK} strokeOpacity={0.35} strokeWidth={1.2} />
          <path d={d.roads.major} fill="none" stroke={INK} strokeOpacity={0.7} strokeWidth={2.6} />
          <path d={d.roads.rail} fill="none" stroke={INK} strokeOpacity={0.55} strokeWidth={2} strokeDasharray="6 4" />
        </g>
      </Pane>
      {solids(1, [{ tag: 'path', attrs: { d: d.buildings, clipPath: `url(#${clip})` }, colour: '#6F8AA6', h: BUILDING_PX }], w, h)}

      <Pane i={2} label={labels[2]} d={d}>
        {bound}
      </Pane>
      {solids(
        2,
        d.noise.map(([x, y, size, db]) => ({
          tag: 'rect',
          attrs: { x: x + 1, y: y + 1, width: size - 2, height: size - 2 },
          colour: noiseColour(db),
          h: (db - NOISE_MIN) * NOISE_PX + 2,
        })),
        w,
        h,
      )}

      <Pane i={3} label={labels[3]} d={d}>
        {bound}
      </Pane>
      {solids(3, d.homes.map(([x, y, floors]) => ({ tag: 'circle', attrs: { cx: x, cy: y, r: 6 }, colour: '#DCE5EE', h: floors * FLOOR_PX })), w, h)}

      <Pane i={4} label={labels[4]} d={d}>
        {bound}
      </Pane>
      {solids(
        4,
        loud.map(([x, y]) =>
          top.some(([tx, ty]) => tx === x && ty === y)
            ? { tag: 'rect', attrs: { x: x - 10, y: y - 10, width: 20, height: 20, rx: 4 }, colour: AMBER, h: RESULT_PX, edge: CANVAS, top: { stroke: '#FFE2A8', strokeWidth: 3 } }
            : { tag: 'rect', attrs: { x: x - 7, y: y - 7, width: 14, height: 14, rx: 3 }, colour: RAMP[3], h: RESULT_PX / 2, edge: CANVAS, top: { stroke: CANVAS, strokeWidth: 2.5 } },
        ),
        w,
        h,
      )}

      {/* Points the markers stand on: the tops of the 2 amber blocks. */}
      <Plane i={4} z={RESULT_PX} w={w} h={h}>
        {top.map(([x, y]) => (
          <i key={`${x},${y}`} data-probe className="absolute w-px h-px" style={{ left: x * U, top: y * U }} />
        ))}
      </Plane>
    </>
  )
}

export default function HeroLayers({ alignRef }: { alignRef?: RefObject<HTMLElement | null> }) {
  const { t, language } = useLanguage()
  const reduce = useReducedMotion()
  const figureRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const markersRef = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<StackData | null>(null)
  const [loadError, setLoadError] = useState(false)
  const { scrollY } = useScroll()

  // The finished still is a fallback, not the loading frame of the flat-to-isometric animation.
  useEffect(() => {
    if (reduce !== false) return
    let live = true
    fetch(`${basePath}/data/hinwil-road-noise.json`)
      .then((r) => { if (!r.ok) throw new Error('Hero data unavailable'); return r.json() })
      .then((json: StackData) => live && setData(json))
      .catch(() => { if (live) setLoadError(true) })
    return () => {
      live = false
    }
  }, [reduce])

  const top = useMemo(
    () => (data ? data.homes.filter((home) => home[3] > data.limitDb).sort((a, b) => b[3] - a[3]).slice(0, 2) : []),
    [data],
  )

  // p = 0: top-down 2D view; p = 1: the exploded stack. Only styles change on scroll, React does not render.
  const apply = (p: number) => {
    const stage = stageRef.current
    const scene = sceneRef.current
    if (!stage || !scene || !data || reduce) return
    const box = stage.getBoundingClientRect()
    const wide = window.matchMedia('(min-width: 1024px)').matches
    const s = S_BASE * Math.min(box.width / 768, box.height / 740)
    // CSS scale() shrinks x and y only; shrink the depth too so the stack fits a phone.
    const depthScale = wide ? 1 : Math.min(1, box.width / 768, box.height / 740)
    const tilt = smooth(0, 0.55, p)
    const lift = smooth(0.2, 0.9, p)
    const zoom = (s / U) * (ZOOM0 + (1 - ZOOM0) * smooth(0, 0.6, p))
    scene.style.transform = `rotateX(${RX * tilt}deg) rotateZ(${RZ * tilt}deg) scale(${zoom})`
    scene.style.left = `${CX0 + (CX - CX0) * tilt}%`
    const text = wide ? alignRef?.current?.getBoundingClientRect() : undefined
    const ty = text ? (text.top + text.bottom) / 2 - box.top : box.height * (CY / 100)
    const cy = wide ? CY : box.height < 360 ? 60 : 54
    scene.style.top = `calc(${(ty * (1 - tilt)).toFixed(1)}px + ${(cy * tilt).toFixed(2)}%)`
    const side = paneSide(tilt)
    scene.querySelectorAll<HTMLElement>('[data-pane]').forEach((el) => {
      el.style.boxShadow = side
    })
    scene.querySelectorAll<HTMLElement>('[data-i]').forEach((el) => {
      const i = Number(el.dataset.i)
      const z = Number(el.dataset.z)
      el.style.transform = `translateZ(${((i - MIDDLE) * GAP + z) * lift * depthScale}px)`
      el.style.opacity = String(i === 0 ? 1 : smooth(0.18 + 0.07 * (i - 1), 0.38 + 0.07 * (i - 1), p))
    })
    const end = smooth(0.85, 0.98, p)
    scene.querySelectorAll<HTMLElement>('[data-label]').forEach((el) => {
      el.style.opacity = String(end)
    })
    // The markers are flat over the scene: a 3D marker plane was hidden by Chrome among many 3D planes.
    const probes = scene.querySelectorAll<HTMLElement>('[data-probe]')
    const marks = markersRef.current?.children
    probes.forEach((probe, k) => {
      const m = marks?.[k] as HTMLElement | undefined
      if (!m) return
      const r = probe.getBoundingClientRect()
      const lh = MARKER_PX * s
      m.style.left = `${r.left - box.left}px`
      m.style.top = `${r.top - box.top - lh}px`
      m.style.height = `${lh}px`
      m.style.opacity = String(end)
    })
  }
  const progress = (y: number) => {
    const wide = window.matchMedia('(min-width: 1024px)').matches
    const distance = wide ? y / (HERO_SCROLL * 0.8) : (80 - (figureRef.current?.getBoundingClientRect().top ?? 80)) / 600
    return Math.min(1, Math.max(0, distance))
  }

  useMotionValueEvent(scrollY, 'change', (y) => apply(progress(y)))
  useLayoutEffect(() => {
    apply(progress(scrollY.get()))
    const again = () => apply(progress(scrollY.get()))
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
    // apply reads the refs and data of this render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, top])

  const format = (db: number) =>
    `${db.toLocaleString(language === 'es' ? 'es' : 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} dB`
  // The same HTML on the server and in the browser (the server does not know the motion setting): CSS picks the
  // still or the scene.
  return (
    <figure ref={figureRef} className="relative motion-safe:max-lg:h-[calc(max(65svh,240px)+680px)]">
      <div className="motion-safe:max-lg:sticky motion-safe:max-lg:top-20">
      <div className="relative h-[65svh] min-h-[240px] lg:h-[calc(100dvh-190px)] lg:min-h-[560px]">
      {/* Reduced motion and failed scene data retain the finished still. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        data-hero-still
        src={`${basePath}/data/hinwil-road-noise.webp`}
        alt={t.hero.layersAlt}
        width={1468}
        height={1518}
        fetchPriority="high"
        className={`absolute inset-0 w-full h-full object-contain ${loadError && !data ? '' : 'motion-safe:hidden'}`}
      />
      <motion.div
        ref={stageRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: data ? 1 : 0 }}
        transition={{ duration: 0.4 }}
        role="img"
        aria-label={t.hero.layersAlt}
        className={`absolute inset-0 ${data ? 'hidden motion-safe:block' : 'hidden'}`}
        style={{ perspective: '1800px', perspectiveOrigin: '50% 45%' }}
      >
        <div
          ref={sceneRef}
          className="absolute"
          style={{
            left: `${CX0}%`,
            top: `${CY}%`,
            width: (data?.width ?? 800) * U,
            height: (data?.height ?? 760) * U,
            marginLeft: (-(data?.width ?? 800) * U) / 2,
            marginTop: (-(data?.height ?? 760) * U) / 2,
            transformStyle: 'preserve-3d',
          }}
        >
          {data && <Stack d={data} labels={t.hero.layers} top={top} />}
        </div>
        <div ref={markersRef} className="absolute inset-0 pointer-events-none" aria-hidden>
          {top.map(([x, y, , db]) => (
            <div key={`${x},${y}`} className="absolute w-[3px] -translate-x-1/2 opacity-0" style={{ background: AMBER }}>
              <span
                className="absolute bottom-[calc(100%+4px)] left-1/2 font-mono text-[10.5px] font-medium whitespace-nowrap"
                style={{ color: AMBER, writingMode: 'vertical-rl', transform: 'translateX(-50%) rotate(180deg)' }}
              >
                {format(db)}
              </span>
            </div>
          ))}
        </div>
      </motion.div>
      </div>
      <figcaption className="mt-3 text-xs text-ink/55 text-center lg:text-left">{t.hero.layersCaption}</figcaption>
      </div>
      <noscript>
        <style>{'[data-hero-still] { display: block !important; }'}</style>
      </noscript>
    </figure>
  )
}
