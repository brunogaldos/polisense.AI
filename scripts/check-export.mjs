import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

const origin = 'https://polisenseai.com'
const sitemap = await readFile('out/sitemap.xml', 'utf8')
const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
assert.equal(new Set(urls).size, urls.length, 'Sitemap URLs must be unique')
const exported = (await readdir('out', { recursive: true }))
  .filter((path) => path.endsWith('index.html') && !path.startsWith('404/') && !path.startsWith('_not-found/'))
  .map((path) => `${origin}/${path.replace(/index\.html$/, '')}`)
assert.deepEqual([...urls].sort(), exported.sort(), 'Every indexable page must be in the sitemap')

const titles = new Set()
for (const url of urls) {
  const path = new URL(url).pathname
  const html = await readFile(`out${path}index.html`, 'utf8')
  const head = html.match(/<head>([\s\S]*?)<\/head>/)[1]
  const tags = [...head.matchAll(/<(?:meta|link)\b[^>]*>/g)]
    .map(([tag]) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])))
  const canonical = tags.filter((tag) => tag.rel === 'canonical')
  assert.deepEqual(canonical.map((tag) => tag.href), [url], `${path}: one self-referencing canonical`)
  const meta = (name) => tags.find((tag) => tag.name === name || tag.property === name)?.content
  const title = head.match(/<title>(.*?)<\/title>/)[1]
  assert.ok(!titles.has(title), `${path}: unique title`)
  titles.add(title)
  assert.equal(meta('og:url'), url, `${path}: correct social URL`)
  assert.equal(meta('og:title'), title, `${path}: correct social title`)
  assert.equal(meta('twitter:title'), title, `${path}: correct Twitter title`)
  assert.equal(meta('og:description'), meta('description'))
  assert.equal(meta('twitter:description'), meta('description'))
  assert.equal(meta('og:image'), `${origin}/og-image.png`)
  assert.equal(meta('twitter:image'), `${origin}/og-image.png`)
  assert.equal(meta('twitter:card'), 'summary_large_image')
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  assert.equal(blocks.length, 1, `${path}: one structured-data graph`)
  const graph = JSON.parse(blocks[0][1])['@graph']
  assert.ok(graph.some((item) => item['@type'] === 'Organization' && item.sameAs.includes('https://www.linkedin.com/company/polisense-ai/')))
  assert.ok(graph.some((item) => item['@type'] === 'WebSite'))
  if (path === '/') assert.ok(meta('description').length >= 70 && meta('description').length <= 165)
}
const robots = await readFile('out/robots.txt', 'utf8')
for (const agent of ['*', 'OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot']) assert.ok(robots.includes(`User-Agent: ${agent}`))
assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`))
const image = await readFile('out/og-image.png')
assert.equal(image.readUInt32BE(16), 1200)
assert.equal(image.readUInt32BE(20), 630)
console.log(`Export checks passed: ${urls.length} pages, canonicals, social metadata, schema, robots and share image.`)
