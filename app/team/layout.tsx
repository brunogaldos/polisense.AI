import type { ReactNode } from 'react'
import { pageMetadata } from '@/lib/metadata'

export const metadata = pageMetadata('/team/', 'Team | Polisense AI', 'Meet the team building Polisense for climate and infrastructure decisions.')

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
