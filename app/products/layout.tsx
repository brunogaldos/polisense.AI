import type { ReactNode } from 'react'
import { pageMetadata } from '@/lib/metadata'

export const metadata = pageMetadata('/products/', 'Products | Polisense AI', 'Screen solar sites, map water storage, track vegetation and rank climate and infrastructure opportunities with Polisense.')

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
