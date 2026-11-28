import type { MetadataRoute } from 'next'
import { products } from '@/lib/products'
import { siteUrl } from '@/lib/metadata'

export const dynamic = 'force-static'

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/products/', ...products.map(({ slug }) => `/products/${slug}/`), '/platform/', '/blog/', '/team/']
    .map((path) => ({ url: new URL(path, siteUrl).href }))
}
