import type { ReactNode } from 'react'
import { pageMetadata } from '@/lib/metadata'

export const metadata = pageMetadata('/platform/', 'Platform | Polisense AI', 'Explore the geospatial analysis engines behind Polisense: satellite, climate, infrastructure and regulatory data in one platform.')

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
