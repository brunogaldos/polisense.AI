import type { ReactNode } from 'react'
import { pageMetadata } from '@/lib/metadata'

export const metadata = pageMetadata('/blog/', 'Blog | Polisense AI', 'Read how Polisense automates geospatial analysis and environmental assessments, with evidence from real territories.')

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
