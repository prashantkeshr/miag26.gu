// sitemap.xml is an index; each group gets its own file(s) of at most 50,000 URLs.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SITE } from '../../src/seo/jsonld.ts'

const MAX_URLS = 50_000
const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function writeSitemaps(dir: string, groups: Record<string, string[]>, lastmod: string): string[] {
  const files: string[] = []
  for (const [group, paths] of Object.entries(groups)) {
    if (!paths.length) continue
    const parts = Math.ceil(paths.length / MAX_URLS)
    for (let i = 0; i < parts; i++) {
      const name = parts === 1 ? `sitemap-${group}.xml` : `sitemap-${group}-${i + 1}.xml`
      const urls = paths.slice(i * MAX_URLS, (i + 1) * MAX_URLS)
        .map((p) => `<url><loc>${SITE}${xmlEsc(p)}</loc><lastmod>${lastmod}</lastmod></url>`)
      writeFileSync(join(dir, name),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`)
      files.push(name)
    }
  }
  writeFileSync(join(dir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    files.map((f) => `<sitemap><loc>${SITE}/${f}</loc><lastmod>${lastmod}</lastmod></sitemap>`).join('\n') +
    `\n</sitemapindex>\n`)
  return files
}
