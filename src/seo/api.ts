// The API guide at /developers: one source for the app's page and the prerendered one.
// The "API" is the static JSON at data.movi.guru, so everything here describes files, not a server.
import { DATA_SITE } from './paths.ts'

export const API_URL = DATA_SITE
export const API_PATH = '/developers'
export const API_TITLE = 'Film and TV data API'
export const API_INTRO = 'Films, series, people and where to watch, as plain JSON files. There is no key and no sign-up: fetch a URL and use what comes back, for non-commercial projects.'

export interface ApiRecord { kind: 'film' | 'series' | 'person'; id: string; file: string }

const lastThree = (digits: string) => digits.slice(-3).padStart(3, '0')

/** The file holding a title or person, from its id or its movi.guru address; undefined when it is neither */
export function findRecord(input: string): ApiRecord | undefined {
  const s = input.trim().replace(/[?#].*$/, '').replace(/\/$/, '')
  const film = s.match(/(?:^|\/movie\/)MOV-(\d{8})$/i)
  if (film) return { kind: 'film', id: `MOV-${film[1]}`, file: `content/${film[1].slice(0, 6)}.json` }
  const person = s.match(/(?:^|\/person\/)nm(\d{7,})$/i)
  if (person) return { kind: 'person', id: `nm${person[1]}`, file: `people/${lastThree(person[1])}.json` }
  const series = s.match(/(?:^TV-|\/tv\/)(\d+)$/i)
  if (series) return { kind: 'series', id: `TV-${series[1]}`, file: `tv/${lastThree(series[1])}.json` }
  return undefined
}

/** One record out of its file: film files are lists, the others are objects keyed by id */
export function pickRecord(r: ApiRecord, data: unknown): unknown {
  if (Array.isArray(data)) return data.find((x: { id?: string }) => x.id === r.id)
  return (data as Record<string, unknown>)[r.id]
}

export interface ApiEndpoint {
  /** Path with {placeholders} */
  path: string
  /** A real file, for the "open" link and the tests */
  example: string
  desc: string
  /** What each position holds, for files made of rows instead of objects */
  columns?: string[]
}

export const API_GROUPS: { title: string; intro: string; endpoints: ApiEndpoint[] }[] = [
  {
    title: 'Titles and people',
    intro: 'Full records. Many records share a file, so work out the file from the id, then pick your record out of it.',
    endpoints: [
      { path: 'content/{first 6 digits}.json', example: 'content/003056.json', desc: 'Films. MOV-00305635 is in content/003056.json. A list of film objects: plot, cast, crew, ratings, certificates, budget, trailers and where to watch.' },
      { path: 'tv/{last 3 digits}.json', example: 'tv/399.json', desc: 'Series. TV-1399 is in tv/399.json; pad short numbers with zeros (TV-46 is in tv/046.json). An object keyed by series id.' },
      { path: 'tv-seasons/{number}.json', example: 'tv-seasons/1399.json', desc: 'Every season of one series. TV-1399 is tv-seasons/1399.json. Each episode is a row.',
        columns: ['number', 'name', 'air date', 'minutes', 'rating', 'votes', 'still image', 'overview'] },
      { path: 'people/{last 3 digits}.json', example: 'people/138.json', desc: 'People and their film credits. nm0000138 is in people/138.json. An object keyed by person id; each credit is a row.',
        columns: ['film id', 'role', 'character'] },
      { path: 'people-bio/{last 3 digits}.json', example: 'people-bio/138.json', desc: 'Biography, birthday and birthplace, in the same files as people. Not everyone has one.' },
      { path: 'people-tv/{last 3 digits}.json', example: 'people-tv/138.json', desc: 'Series credits, in the same files as people. Each credit is a row.',
        columns: ['series number', 'role', 'character or job', 'episodes'] },
      { path: 'collections/index.json', example: 'collections/index.json', desc: 'Film series such as trilogies: name and film ids in release order.' },
    ],
  },
  {
    title: 'Lists for search and filters',
    intro: 'Small rows for every title, so you can search or filter without opening the full records. The rows are under "rows".',
    endpoints: [
      { path: 'search/core.json', example: 'search/core.json', desc: 'The 8,000 films with the most votes. Start here.',
        columns: ['film number', 'title', 'year', 'poster', 'genres (number)', 'rating', 'votes', 'language', 'countries', 'versions released in India'] },
      { path: 'search/rest.json', example: 'search/rest.json', desc: 'The other 42,000 films, in the same columns.',
        columns: ['film number', 'title', 'year', 'poster', 'genres (number)', 'rating', 'votes', 'language', 'countries', 'versions released in India'] },
      { path: 'search/tv.json', example: 'search/tv.json', desc: 'About 10,000 series.',
        columns: ['series number', 'title', 'first year', 'poster', 'genres (number)', 'rating', 'votes', 'language', 'countries', 'last year', 'seasons', 'limited series (1 or 0)', 'original title', 'versions released in India'] },
      { path: 'search/people.json', example: 'search/people.json', desc: 'The 20,000 people with the most credits.',
        columns: ['person id', 'name', 'photo', 'films', 'best-known film'] },
      { path: 'search/aka.json', example: 'search/aka.json', desc: 'Original titles, where they differ from the English one.', columns: ['film number', 'original title'] },
    ],
  },
  {
    title: 'Where to watch',
    intro: 'Countries: IN, US, GB, JP, KR and AU. Each file lists services, and the numbers of the titles on them.',
    endpoints: [
      { path: 'search/streaming-{country}.json', example: 'search/streaming-IN.json', desc: 'Films to stream in a country, by service: providers["Netflix"] is a list of film numbers. Renting and buying are only in the full film record.' },
      { path: 'search/tv-streaming-{country}.json', example: 'search/tv-streaming-IN.json', desc: 'The same for series, with series numbers.' },
      { path: 'v1/markets/index.json', example: 'v1/markets/index.json', desc: 'The six countries, with their languages and currency.' },
    ],
  },
  {
    title: 'About the data',
    intro: 'Check this file to see whether anything changed since you last fetched.',
    endpoints: [
      { path: 'manifest.json', example: 'manifest.json', desc: 'When the data was built ("generatedAt") and how many records it holds.' },
    ],
  },
]

export const API_EXAMPLES: { label: string; code: string }[] = [
  {
    label: 'JavaScript',
    code: `const API = '${API_URL}'
const get = async (path) => {
  const res = await fetch(\`\${API}/\${path}\`)
  if (!res.ok) throw new Error(\`\${path}: \${res.status}\`)
  return res.json()
}

// 1. Find the film in the search list
const { rows } = await get('search/core.json')
const [number] = rows.find(([, title, year]) => title === 'Inception' && year === 2010)

// 2. Open the file that holds it, and pick it out
const digits = String(number).padStart(8, '0')
const films = await get(\`content/\${digits.slice(0, 6)}.json\`)
const film = films.find((f) => f.id === \`MOV-\${digits}\`)

console.log(film.title, film.rating)
console.log(film.availability?.IN?.map((offer) => \`\${offer.p} (\${offer.t})\`))`,
  },
  {
    label: 'Python',
    code: `import requests

API = '${API_URL}'

def get(path):
    res = requests.get(f'{API}/{path}', timeout=30)
    res.raise_for_status()
    return res.json()

# 1. Find the film in the search list
rows = get('search/core.json')['rows']
number = next(r[0] for r in rows if r[1] == 'Inception' and r[2] == 2010)

# 2. Open the file that holds it, and pick it out
digits = f'{number:08d}'
films = get(f'content/{digits[:6]}.json')
film = next(f for f in films if f['id'] == f'MOV-{digits}')

print(film['title'], film['rating'])
for offer in (film.get('availability') or {}).get('IN', []):
    print(offer['p'], offer['t'])`,
  },
  {
    label: 'curl',
    code: `# One film (needs jq)
curl -s --compressed ${API_URL}/content/003056.json | jq '.[] | select(.id == "MOV-00305635")'

# When the data was last built
curl -s --compressed ${API_URL}/manifest.json | jq -r .generatedAt`,
  },
]

export const API_NOTES: { term: string; text: string }[] = [
  { term: 'Finding an id', text: 'It is the last part of any page address on this site: movi.guru/movie/MOV-00305635, movi.guru/person/nm0000138. A series page such as movi.guru/tv/1399 has the id TV-1399.' },
  { term: 'Film numbers', text: 'Lists store 305635 for MOV-00305635. Pad the number to eight digits to get the id back.' },
  { term: 'Images', text: 'Paths that start with "/" need https://image.tmdb.org/t/p/w500 in front. w185, w342 and original work too.' },
  { term: 'Genres in lists', text: 'One number stands for all of a title\'s genres. The file\'s "genres" list names them: a title has genre i when (number & (1 << i)) is not 0.' },
  { term: 'Offers', text: 'In "availability", p is the service, t is how (subscription, free, ad_supported, rent or buy), l is its logo and u is a page with the links.' },
  { term: 'Missing values', text: 'A field we have no data for may be null, empty or left out. Check before you use it.' },
]

export const API_RULES: string[] = [
  'Non-commercial use only. The data comes from IMDb, TMDB and JustWatch, and their terms apply to you too. A commercial product needs its own agreements with them.',
  'Show the credit line below wherever you show the data.',
  'Keep a copy of what you fetch instead of asking again for every visitor. The data changes about once a month; manifest.json tells you when.',
  'The files work from any website (CORS is open) and from any server. There is no uptime promise, and file formats can change, so handle errors.',
  'Where to watch is a snapshot, not live. Tell people to check the service before they pay.',
]

export const API_CREDIT = 'Data from MOVI.GURU (https://movi.guru). Ratings and credits: IMDb. Images and details: TMDB. Where to watch: JustWatch. This product uses the TMDB API but is not endorsed or certified by TMDB.'
