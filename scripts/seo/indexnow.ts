// Tell IndexNow engines (Bing, Yandex, Seznam, Naver…) about every URL in the sitemaps.
// Run after a deploy: node scripts/seo/indexnow.ts <folder with sitemap*.xml>. Never fails the workflow.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const HOST = 'movi.guru'
const ENDPOINT = 'https://api.indexnow.org/indexnow'
const BATCH = 10_000

export const sitemapUrls = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'))

export function batches(urls: string[], key: string) {
  const out: { host: string; key: string; keyLocation: string; urlList: string[] }[] = []
  for (let i = 0; i < urls.length; i += BATCH) out.push({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: urls.slice(i, i + BATCH) })
  return out
}

/** The key is public by design: public/{key}.txt contains the key itself */
export function indexNowKey(dir = new URL('../../public/', import.meta.url)): string {
  const f = readdirSync(dir).find((n) => /^[0-9a-f]{32}\.txt$/.test(n))
  if (!f) throw new Error('No IndexNow key file in public/')
  const key = readFileSync(new URL(f, dir), 'utf8').trim()
  if (`${key}.txt` !== f) throw new Error(`IndexNow key file ${f} does not contain its own name`)
  return key
}

async function main(dir: string) {
  const files = readdirSync(dir).filter((f) => /^sitemap-.+\.xml$/.test(f))
  const urls = [...new Set(files.flatMap((f) => sitemapUrls(readFileSync(join(dir, f), 'utf8'))))]
  const key = indexNowKey()
  console.log(`indexnow: ${urls.length} URLs from ${files.length} sitemaps`)
  for (const body of batches(urls, key)) {
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) })
      console.log(`indexnow: ${body.urlList.length} URLs → HTTP ${res.status}`)
    } catch (e) {
      console.log(`indexnow: request failed (${(e as Error).message})`)
    }
  }
}

if (import.meta.main) await main(process.argv[2] ?? 'dist').catch((e) => console.log(`indexnow: skipped (${e.message})`))
