// Post-build: give GitHub Pages a real HTML file for each route so deep links return 200
// with their own <title>/description (Pages serves /movie/X from movie/X.html), write
// 404.html as the SPA fallback for everything else, and generate sitemap.xml.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

const SITE = 'https://movi.guru'
const DIST = 'dist'
const TOP_FILMS = 5000
const TOP_SERIES = 600

const shell = readFileSync(join(DIST, 'index.html'), 'utf8')
const read = (p) => JSON.parse(readFileSync(join(DIST, 'data', p), 'utf8'))
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const clip = (s, n = 160) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s)

function page(path, { title, description, image }) {
  const t = esc(title)
  const d = esc(description)
  let html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${d}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${t}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${d}"`)
    .replace('</head>', `    <link rel="canonical" href="${SITE}${path}" />\n  </head>`)
  if (image) html = html.replace(/(<meta property="og:image" content=")[^"]*"/, `$1${esc(image)}"`)
  const file = join(DIST, path === '/' ? 'index.html' : `${path.slice(1)}.html`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html)
  return path
}

const urls = ['/']
const STATIC = {
  '/top': ['Top 250 films', 'The highest-ranked films, weighted by rating and number of votes.'],
  '/discover': ['Discover films', 'Filter 50,000 films by genre, decade, mood and rating.'],
  '/collections': ['Film series', 'Trilogies, sagas and franchises, every part in release order.'],
  '/watchlist': ['Your watchlist', 'Films you saved on this device.'],
  '/search': ['Search films', 'Search 50,000 films by title.'],
  '/developers': ['Developer data', 'The static JSON files behind MOVI.GURU.'],
}
for (const [path, [title, description]] of Object.entries(STATIC)) {
  urls.push(page(path, { title: `${title} — MOVI.GURU`, description }))
}

// Films: titles from the search index, plots from the content shards
const index = read('search/index.json').slice(0, TOP_FILMS)
const shards = new Map()
for (const e of index) {
  const key = e.id.split('-')[1].slice(0, 5)
  if (!shards.has(key)) {
    const p = join(DIST, 'data', 'content', `${key}.json`)
    shards.set(key, existsSync(p) ? new Map(JSON.parse(readFileSync(p, 'utf8')).map((c) => [c.id, c])) : new Map())
  }
  const c = shards.get(key).get(e.id)
  const rating = e.rating ? ` Rated ${e.rating.toFixed(1)}/10.` : ''
  urls.push(page(`/movie/${e.id}`, {
    title: `${e.title} (${e.year}) — MOVI.GURU`,
    description: clip(`${c?.overview || `${e.title}, a ${e.year} film.`}${rating}`),
    image: e.posterPath,
  }))
}

// Film series
const series = existsSync(join(DIST, 'data', 'collections', 'index.json')) ? read('collections/index.json') : []
const byId = new Map(read('search/index.json').map((e) => [e.id, e]))
for (const s of series.slice(0, TOP_SERIES)) {
  const name = s.name.replace(/\s+Collection$/i, '')
  const first = byId.get(s.parts[0])
  urls.push(page(`/collection/${s.id}`, {
    title: `${name}: all ${s.parts.length} films in order — MOVI.GURU`,
    description: `Every ${name} film in release order, with ratings and where to watch.`,
    image: first?.posterPath,
  }))
}

writeFileSync(join(DIST, '404.html'), shell)
const today = new Date().toISOString().slice(0, 10)
writeFileSync(join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
  `\n</urlset>\n`)

console.log(`prerender: ${urls.length} pages (${index.length} films, ${Math.min(series.length, TOP_SERIES)} series), 404.html, sitemap.xml`)
