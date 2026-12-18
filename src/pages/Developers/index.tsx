import { useState } from 'react'
import { Code, Database, FileJson, Globe, Zap, ChevronRight, Copy, Check } from 'lucide-react'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { DATA_BASE } from '@/services/dataLoader'

const ENDPOINTS = [
  { method: 'GET', path: `${DATA_BASE}/manifest.json`, desc: 'Dataset counts and build date' },
  { method: 'GET', path: `${DATA_BASE}/content/003056.json`, desc: 'Films by shard: the first six digits of a MOV- id (MOV-00305635 is in 003056)' },
  { method: 'GET', path: `${DATA_BASE}/people/138.json`, desc: 'People by shard: the last three digits of their id (nm0000138 is in 138)' },
  { method: 'GET', path: `${DATA_BASE}/collections/index.json`, desc: 'Film series, parts in release order' },
  { method: 'GET', path: `${DATA_BASE}/v1/providers/index.json`, desc: 'Streaming providers' },
  { method: 'GET', path: `${DATA_BASE}/v1/markets/index.json`, desc: 'Supported countries' },
  { method: 'GET', path: `${DATA_BASE}/search/core.json`, desc: 'Search index, 8,000 most-voted films. Rows are [id number, title, year, poster, genre bitmask, rating, votes, language, countries]' },
  { method: 'GET', path: `${DATA_BASE}/search/rest.json`, desc: 'Search index, the other 42,000 films (same row format)' },
  { method: 'GET', path: `${DATA_BASE}/search/aka.json`, desc: 'Original titles that differ from the English one. Rows are [id number, original title]' },
  { method: 'GET', path: `${DATA_BASE}/search/people.json`, desc: 'The 20,000 most-credited people. Rows are [id, name, photo, films, best-known film]' },
  { method: 'GET', path: `${DATA_BASE}/search/streaming-IN.json`, desc: 'Provider → film id numbers streaming in a country (IN, US, GB, JP, KR, AU)' },
  { method: 'GET', path: `${DATA_BASE}/people-bio/138.json`, desc: 'Biographies and dates, same shards as people' },
  { method: 'GET', path: `${DATA_BASE}/search/tv.json`, desc: 'The 10,000 most-voted TV series. Rows are [TMDB id, title, first year, poster, genre bitmask, rating, votes, language, countries, last year, seasons, limited (1/0), original title]' },
  { method: 'GET', path: `${DATA_BASE}/tv/399.json`, desc: 'TV series by shard: the last three digits of the TMDB id (TV-1399 is in 399). Cast, crew, seasons, trailers, where to watch' },
  { method: 'GET', path: `${DATA_BASE}/tv-seasons/1399.json`, desc: 'Every season and episode of one series. Episodes are [number, name, air date, runtime, rating, votes, still, overview]' },
  { method: 'GET', path: `${DATA_BASE}/search/tv-streaming-IN.json`, desc: 'Provider → series TMDB ids streaming in a country' },
  { method: 'GET', path: `${DATA_BASE}/people-tv/138.json`, desc: 'Series credits per person, same shards as people. Credits are [TMDB series id, role, character or job, episodes]' },
]

const QUICK_START = `// A film lives in the shard named by the first six digits of its id
const id = 'MOV-00305635'
const shard = await fetch(\`/data/content/\${id.split('-')[1].slice(0, 6)}.json\`).then((r) => r.json())
const film = shard.find((f) => f.id === id)
console.log(film.title, film.availability?.IN)

// A person lives in the shard named by the last three digits of their id
const people = await fetch('/data/people/138.json').then((r) => r.json())
console.log(people['nm0000138'].credits.length)`

const SAMPLE_CONTENT = `{
  "id": "MOV-00305635",
  "title": "Inception",
  "year": 2010,
  "runtime": 148,
  "genres": ["Action", "Adventure", "Sci-Fi"],
  "rating": 8.8,
  "cast": [
    { "personId": "nm0000138", "name": "Leonardo DiCaprio",
      "character": "Dom Cobb", "profilePath": "/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg" }
  ],
  "crew": [{ "personId": "nm0634240", "name": "Christopher Nolan", "role": "director" }],
  "collection": null,
  "availability": {
    "IN": [{ "p": "JioHotstar", "t": "subscription", "u": "https://…" }]
  }
}`

const SAMPLE_PERSON = `{
  "nm0000138": {
    "id": "nm0000138",
    "name": "Leonardo DiCaprio",
    "photo": "/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg",
    "born": 1974,
    "professions": ["actor", "producer"],
    "credits": [["MOV-00305635", "actor", "Dom Cobb"]]
  }
}`

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text).catch(() => {})
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }}
      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-secondary)]
        hover:bg-[var(--bg-surface)] transition-colors"
      title="Copy"
    >
      {copied ? <Check size={13} className="text-[var(--green)]" /> : <Copy size={13} />}
    </button>
  )
}

export function DevelopersPage() {
  const [activeEndpoint, setActiveEndpoint] = useState(ENDPOINTS[1])
  const [response, setResponse] = useState('')
  const [loading, setLoading] = useState(false)

  useDocumentMeta({
    title: 'Developer API',
    description:
      'The static JSON files behind MOVI.GURU: films, people, film series and where to watch.',
  })

  const tryEndpoint = async (path: string) => {
    setLoading(true)
    setResponse('')
    const url = path
    try {
      const res = await fetch(url)
      const data = await res.json() as unknown
      setResponse(JSON.stringify(data, null, 2))
    } catch (e) {
      setResponse(`// Error fetching ${url}\n// ${e}`)
    }
    setLoading(false)
  }

  return (
    <main className="pt-20 pb-16 min-h-screen">
      <div className="shell">
        {/* Header */}
        <div className="py-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-4
            bg-[var(--accent-glow)] border border-[var(--accent)]/30
            text-[var(--accent)] text-xs font-semibold">
            <Code size={12} /> Developer Platform
          </div>
          <h1 className="text-4xl font-bold text-[var(--text-primary)] mb-4">
            Static Data API
          </h1>
          <p className="text-[var(--text-secondary)] text-lg leading-relaxed">
            Every content record, person profile, provider directory and availability pack
            is a publicly accessible static JSON resource. No API key. No rate limits.
          </p>
        </div>

        {/* Feature grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
          {[
            { icon: <Zap size={18} />, title: 'Zero Config', desc: 'No API keys, no auth, no setup required' },
            { icon: <Database size={18} />, title: 'Structured Data', desc: 'Versioned JSON with consistent schemas' },
            { icon: <Globe size={18} />, title: 'Global Markets', desc: 'Availability packs per country/territory' },
            { icon: <FileJson size={18} />, title: 'Open Schema', desc: 'Documented JSON schemas for every entity' },
          ].map((f) => (
            <div key={f.title} className="p-5 rounded-[var(--radius-xl)]
              bg-[var(--bg-surface)] border border-[var(--border)]">
              <div className="w-9 h-9 rounded-[var(--radius)] bg-[var(--accent-glow)]
                border border-[var(--accent)]/20 flex items-center justify-center
                text-[var(--accent)] mb-3">
                {f.icon}
              </div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-1">{f.title}</h3>
              <p className="text-xs text-[var(--text-muted)]">{f.desc}</p>
            </div>
          ))}
        </div>

        {/* Quick start */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-[var(--text-primary)] mb-4">Quick Start</h2>
          <div className="bg-[var(--bg-card)] border border-[var(--border)]
            rounded-[var(--radius-xl)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
              <span className="text-xs font-mono text-[var(--text-muted)]">JavaScript</span>
              <CopyButton text={QUICK_START} />
            </div>
            <pre className="p-4 text-xs font-mono text-[var(--accent)] overflow-x-auto leading-relaxed">
{QUICK_START}
            </pre>
          </div>
        </section>

        {/* API Playground */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-[var(--text-primary)] mb-4">API Playground</h2>
          <div className="grid lg:grid-cols-2 gap-4">
            {/* Endpoints */}
            <div className="bg-[var(--bg-surface)] border border-[var(--border)]
              rounded-[var(--radius-xl)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border)]">
                <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide">
                  Endpoints
                </p>
              </div>
              <div className="p-2">
                {ENDPOINTS.map((ep) => (
                  <button
                    key={ep.path}
                    onClick={() => { setActiveEndpoint(ep); tryEndpoint(ep.path) }}
                    className={`w-full text-left p-3 rounded-[var(--radius)] mb-1 transition-colors
                      ${activeEndpoint.path === ep.path
                        ? 'bg-[var(--accent-glow)] border border-[var(--accent)]/30'
                        : 'hover:bg-[var(--bg-card)]'
                      }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded
                        bg-[var(--green)]/15 text-[var(--green)] flex-shrink-0 mt-0.5">
                        {ep.method}
                      </span>
                      <div>
                        <p className="text-xs font-mono text-[var(--text-primary)] leading-tight">
                          {ep.path}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{ep.desc}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Response */}
            <div className="bg-[var(--bg-card)] border border-[var(--border)]
              rounded-[var(--radius-xl)] overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide">
                  Response
                </p>
                <div className="flex items-center gap-2">
                  {response && <CopyButton text={response} />}
                  <button
                    onClick={() => tryEndpoint(activeEndpoint.path)}
                    disabled={loading}
                    className="text-xs px-2.5 py-1 rounded bg-[var(--accent)] text-[#080c14]
                      font-semibold hover:bg-[var(--accent-dim)] transition-colors
                      disabled:opacity-50"
                  >
                    {loading ? 'Fetching...' : 'Try it →'}
                  </button>
                </div>
              </div>
              <div className="flex-1 p-4 overflow-auto max-h-80">
                {!response && !loading && (
                  <div className="flex flex-col items-center justify-center h-full text-center py-8">
                    <ChevronRight size={24} className="text-[var(--text-muted)] mb-2" />
                    <p className="text-sm text-[var(--text-muted)]">Select an endpoint and click "Try it"</p>
                  </div>
                )}
                {loading && (
                  <div className="flex items-center justify-center h-full">
                    <div className="w-6 h-6 border-2 border-[var(--accent)] border-t-transparent
                      rounded-full animate-spin" />
                  </div>
                )}
                {response && (
                  <pre className="text-[11px] font-mono text-[var(--accent)] whitespace-pre-wrap
                    leading-relaxed break-all">
                    {response.slice(0, 2000)}{response.length > 2000 ? '\n// ... truncated' : ''}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Schema examples */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-[var(--text-primary)] mb-4">Schema Examples</h2>
          <div className="grid lg:grid-cols-2 gap-4">
            {[
              { title: 'Content Object', code: SAMPLE_CONTENT },
              { title: 'Person record', code: SAMPLE_PERSON },
            ].map(({ title, code }) => (
              <div key={title} className="bg-[var(--bg-card)] border border-[var(--border)]
                rounded-[var(--radius-xl)] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{title}</span>
                  <CopyButton text={code} />
                </div>
                <pre className="p-4 text-xs font-mono text-[var(--accent)] overflow-x-auto leading-relaxed">
                  {code}
                </pre>
              </div>
            ))}
          </div>
        </section>

        {/* Disclaimer */}
        <div className="p-5 rounded-[var(--radius-xl)] bg-[var(--bg-surface)] border border-[var(--border)]">
          <p className="text-sm font-semibold text-[var(--text-primary)] mb-2">API Limitations</p>
          <ul className="space-y-1">
            {[
              'This is a static file API — no dynamic queries, no server-side processing',
              'No API keys or authentication',
              'No server-side rate limiting — please be courteous with request frequency',
              'Where-to-watch offers come from JustWatch and are refreshed when the dataset is rebuilt, not in real time',
              'Always verify final availability on the provider before subscribing',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
                <span className="mt-1 text-[var(--accent)] flex-shrink-0">·</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  )
}
