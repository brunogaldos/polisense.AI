import type { Metadata } from 'next'

export const siteUrl = 'https://polisenseai.com'
export const siteTitle = 'Polisense AI | Geospatial Analysis for Climate and Infrastructure'
export const siteDescription = 'Polisense turns satellite, climate, infrastructure and regulatory data into ranked answers on where to invest, protect and intervene.'
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const image = { url: `${basePath}/og-image.png`, width: 1200, height: 630, alt: 'Polisense AI: map layers become ranked answers for a territory' }
  return {
    title,
    description,
    alternates: { canonical: new URL(path, siteUrl).href },
    openGraph: { type: 'website', title, description, url: new URL(path, siteUrl).href, siteName: 'Polisense AI', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
