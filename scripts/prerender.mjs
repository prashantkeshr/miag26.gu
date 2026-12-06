// Post-build: give GitHub Pages a real HTML file for each route so deep links return 200
// with their own <title>/description (Pages serves /movie/X from movie/X.html), write
// 404.html as the SPA fallback for everything else, and generate sitemap.xml.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, copyFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const SITE = 'https://movi.guru'
const DIST = 'dist'
const TOP_FILMS = 5000
const TOP_SERIES = 600
const TOP_TV = 2500

const shell = readFileSync(join(DIST, 'index.html'), 'utf8')
const read = (p) => JSON.parse(readFileSync(join(DIST, 'data', p), 'utf8'))
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Search index rows: [idNumber, title, year, posterPath, genreBitmask, rating, votes]
function readIndex() {
  return ['core', 'rest'].flatMap((part) => {
    const { posterPrefix, rows } = read(`search/${part}.json`)
    return rows.map(([n, title, year, poster, , rating, votes]) => ({
      id: `MOV-${String(n).padStart(8, '0')}`, title, year, rating, votes,
      posterPath: poster ? posterPrefix + poster : undefined,
    }))
  })
}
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
  '/top/tv': ['Top 250 TV series', 'The highest-ranked TV series, weighted by rating and number of votes.'],
  '/tv': ['TV series', 'Browse 10,000 TV series by genre, decade, country and streaming service, with episode guides and ratings.'],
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
const fullIndex = readIndex()
const index = fullIndex.slice(0, TOP_FILMS)
const shards = new Map()
for (const e of index) {
  const key = e.id.split('-')[1].slice(0, 6)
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
const byId = new Map(fullIndex.map((e) => [e.id, e]))
for (const s of series.slice(0, TOP_SERIES)) {
  const name = s.name.replace(/\s+Collection$/i, '')
  const first = byId.get(s.parts[0])
  urls.push(page(`/collection/${s.id}`, {
    title: `${name}: all ${s.parts.length} films in order — MOVI.GURU`,
    description: `Every ${name} film in release order, with ratings and where to watch.`,
    image: first?.posterPath,
  }))
}

// TV series: the most-voted ones, plots from the tv shards
let nTv = 0
if (existsSync(join(DIST, 'data', 'search', 'tv.json'))) {
  const { rows } = read('search/tv.json')
  const tvShards = new Map()
  for (const [tid, title, year, poster, , rating, , , , endYear, seasons, mini] of rows.slice(0, TOP_TV)) {
    const key = String(tid).slice(-3).padStart(3, '0')
    if (!tvShards.has(key)) {
      const p = join(DIST, 'data', 'tv', `${key}.json`)
      tvShards.set(key, existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {})
    }
    const s = tvShards.get(key)[`TV-${tid}`]
    const span = year ? (endYear && endYear !== year ? `${year}–${endYear}` : !endYear && !mini ? `${year}–` : `${year}`) : ''
    const about = `${mini ? 'Limited series' : 'TV series'}${span ? ` (${span})` : ''}${seasons > 1 ? `, ${seasons} seasons` : ''}.`
    urls.push(page(`/tv/${tid}`, {
      title: `${title} (${mini ? 'limited series' : 'TV series'}${span ? ` ${span}` : ''}) — MOVI.GURU`,
      description: clip(`${s?.overview || `${title}.`} ${about}${rating ? ` Rated ${rating.toFixed(1)}/10.` : ''} Episode guide and where to watch.`),
      image: poster ? `https://image.tmdb.org/t/p/w500${poster}` : undefined,
    }))
    nTv++
  }
}

// People with the most films on the site
const TOP_PEOPLE = 3000
const peopleDir = join(DIST, 'data', 'people')
let nPeople = 0
if (existsSync(peopleDir)) {
  const all = []
  for (const f of readdirSync(peopleDir)) {
    for (const p of Object.values(JSON.parse(readFileSync(join(peopleDir, f), 'utf8')))) {
      all.push({ p, n: new Set(p.credits.map((c) => c[0])).size })
    }
  }
  all.sort((a, b) => b.n - a.n)
  const bios = new Map()
  for (const { p, n } of all.slice(0, TOP_PEOPLE)) {
    const shard = p.id.replace(/\D/g, '').slice(-3).padStart(3, '0')
    if (!bios.has(shard)) {
      const bp = join(DIST, 'data', 'people-bio', `${shard}.json`)
      bios.set(shard, existsSync(bp) ? JSON.parse(readFileSync(bp, 'utf8')) : {})
    }
    const bio = bios.get(shard)[p.id]?.bio
    const best = p.credits.map((c) => byId.get(c[0])).filter(Boolean).sort((a, b) => b.votes - a.votes)[0]
    urls.push(page(`/person/${p.id}`, {
      title: `${p.name} — MOVI.GURU`,
      description: clip(bio || `${p.name}: ${n} films on MOVI.GURU${best ? `, including ${best.title} (${best.year})` : ''}.`),
      image: p.photo ? `https://image.tmdb.org/t/p/h632${p.photo}` : undefined,
    }))
    nPeople++
  }
}

// A page whose path is also a folder (/tv has /tv/1399, /top has /top/tv): Pages may redirect /tv to /tv/,
// so put the same page at tv/index.html too
for (const u of urls) {
  const dir = join(DIST, u.slice(1))
  if (u !== '/' && existsSync(dir) && statSync(dir).isDirectory()) copyFileSync(`${dir}.html`, join(dir, 'index.html'))
}

writeFileSync(join(DIST, '404.html'), shell)
const today = new Date().toISOString().slice(0, 10)
writeFileSync(join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
  `\n</urlset>\n`)

console.log(`prerender: ${urls.length} pages (${index.length} films, ${nTv} TV series, ${Math.min(series.length, TOP_SERIES)} film series, ${nPeople} people), 404.html, sitemap.xml`)
