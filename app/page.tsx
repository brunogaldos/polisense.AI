import HomePage from '@/components/home/HomePage'
import { buildScreeningMap } from '@/lib/geo/screeningMap'
import { pageMetadata, siteTitle, siteDescription } from '@/lib/metadata'

export const metadata = pageMetadata('/', siteTitle, siteDescription)

// Server wrapper: the Arequipa map is projected once at build time, so the
// browser receives plain SVG paths instead of d3-geo and the raw geometry.
export default function Page() {
  return <>
    <link rel="preload" as="image" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/hinwil-road-noise.webp`} fetchPriority="high" />
    <HomePage screening={buildScreeningMap()} />
  </>
}
