import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy } from 'lucide-react'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { DATA_BASE } from '@/services/dataLoader'
import {
  API_CREDIT, API_EXAMPLES, API_GROUPS, API_INTRO, API_NOTES, API_PATH, API_RULES, API_TITLE, API_URL,
  findRecord, pickRecord,
} from '@/seo/api'
import { pageMeta } from '@/seo/meta'
import { breadcrumbLd } from '@/seo/jsonld'

const SECTIONS = [
  { id: 'try', label: 'Try it' },
  { id: 'start', label: 'Get started' },
  { id: 'files', label: 'Files' },
  { id: 'reading', label: 'Reading the data' },
  { id: 'rules', label: 'Rules of use' },
]
const SAMPLES = [
  { id: 'MOV-00305635', label: 'Inception' },
  { id: 'TV-1399', label: 'Game of Thrones' },
  { id: 'nm0000138', label: 'Leonardo DiCaprio' },
]
const META = pageMeta(API_TITLE, API_INTRO)
const LD = breadcrumbLd([{ name: 'Home', url: '/' }, { name: API_TITLE, url: API_PATH }])

const chip = 'rounded-full border border-[var(--line)] px-3.5 py-1.5 text-[14px] font-semibold transition-colors hover:border-[var(--tungsten)] aria-pressed:border-[var(--tungsten)] aria-pressed:text-[var(--tungsten)]'
const h2 = 'font-display text-[clamp(1.6rem,3vw,2.1rem)] font-extrabold leading-none'

function Code({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    setTimeout(() => setState('idle'), 2000)
  }
  return (
    <div className="relative rounded-lg border border-[var(--line-lo)] bg-[var(--screen)]">
      <button type="button" onClick={copy} aria-label={`Copy ${label}`}
        className="absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-md bg-[var(--seat)] px-2.5 py-1.5 text-[13px] font-semibold hover:text-[var(--tungsten)]">
        {state === 'copied' ? <Check size={14} /> : <Copy size={14} />}
        <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select the text to copy' : 'Copy'}</span>
      </button>
      <pre tabIndex={0} className="max-h-[30rem] overflow-auto p-4 pt-12 font-mono text-[13px] leading-relaxed">{text}</pre>
    </div>
  )
}

type Lookup = { state: 'idle' | 'loading' } | { state: 'error'; message: string } | { state: 'done'; file: string; json: string }

/** Paste an address or id, see the file it is in and the record itself */
function TryIt() {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<Lookup>({ state: 'idle' })

  const look = async (value: string) => {
    const record = findRecord(value)
    if (!record) {
      setResult({ state: 'error', message: 'That is not a film, series or person id. Open a title on this site and paste its address here.' })
      return
    }
    setResult({ state: 'loading' })
    try {
      const res = await fetch(`${DATA_BASE}/${record.file}`)
      if (!res.ok && res.status !== 404) throw new Error(String(res.status))
      const found = res.ok ? pickRecord(record, await res.json()) : undefined
      setResult(found
        ? { state: 'done', file: record.file, json: JSON.stringify(found, null, 2) }
        : { state: 'error', message: `${record.id} is not in the data. Check the number.` })
    } catch {
      setResult({ state: 'error', message: 'The file did not load. Check your connection and try again.' })
    }
  }

  return (
    <div className="mt-5">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void look(input) }} className="flex flex-wrap gap-2">
        <label htmlFor="api-id" className="w-full text-[15.5px]">Paste the address of any film, series or person page, or its id</label>
        <input id="api-id" value={input} onChange={(e) => setInput(e.target.value)} placeholder="movi.guru/movie/MOV-00305635"
          autoComplete="off" spellCheck={false}
          className="min-w-0 flex-1 basis-64 rounded-lg border border-[var(--line)] bg-[var(--screen)] px-4 py-2.5 text-[15px] placeholder:text-[var(--dust)]" />
        <button type="submit" disabled={result.state === 'loading'}
          className="rounded-lg bg-[var(--tungsten)] px-5 py-2.5 text-[15px] font-bold text-[var(--tungsten-ink)] hover:bg-[var(--tungsten-hi)] disabled:opacity-60">
          Show the data
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <button key={s.id} type="button" className={chip} onClick={() => { setInput(s.id); void look(s.id) }}>{s.label}</button>
        ))}
      </div>
      <div aria-live="polite" className="mt-4">
        {result.state === 'loading' && <p className="text-[var(--dust)]">Loading…</p>}
        {result.state === 'error' && <p>{result.message}</p>}
        {result.state === 'done' && (
          <>
            <p className="mb-3 text-[15px] [overflow-wrap:anywhere]">
              It is in <a href={`${API_URL}/${result.file}`} target="_blank" rel="noopener" className="font-mono text-[var(--tungsten)] underline underline-offset-4">{`${API_URL}/${result.file}`}</a>
            </p>
            <Code text={result.json} label="the record" />
          </>
        )}
      </div>
    </div>
  )
}

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section id={id} className="mt-14 scroll-mt-24"><h2 className={h2}>{title}</h2>{children}</section>
)

/** The API guide. Its text lives in src/seo/api.ts, shared with the prerendered page. */
export function DevelopersPage() {
  const [lang, setLang] = useState(0)
  useDocumentMeta({ ...META, jsonLd: LD })
  useReleaseStatic(true)

  return (
    <main className="shell pt-28 pb-16 page-enter">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_13rem]">
        <article className="min-w-0 max-w-[80ch]">
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.4rem)] font-extrabold leading-[0.95] tracking-tight">{API_TITLE}</h1>
          <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed">{API_INTRO}</p>
          <p className="mt-3 text-[15.5px]">Every address starts with <code className="font-mono text-[var(--tungsten)]">{API_URL}</code></p>

          <Section id="try" title="Try it"><TryIt /></Section>

          <Section id="start" title="Get started">
            <div role="group" aria-label="Language" className="my-5 flex flex-wrap gap-2">
              {API_EXAMPLES.map((e, i) => (
                <button key={e.label} type="button" aria-pressed={i === lang} onClick={() => setLang(i)} className={chip}>{e.label}</button>
              ))}
            </div>
            <Code key={lang} text={API_EXAMPLES[lang].code} label={`the ${API_EXAMPLES[lang].label} example`} />
          </Section>

          <Section id="files" title="Files">
            {API_GROUPS.map((g) => (
              <div key={g.title} className="mt-8">
                <h3 className="text-[19px] font-bold">{g.title}</h3>
                <p className="mt-2 text-[15.5px] leading-relaxed">{g.intro}</p>
                <dl className="mt-3 divide-y divide-[var(--line-lo)]">
                  {g.endpoints.map((e) => (
                    <div key={e.path} className="py-4">
                      <dt>
                        <a href={`${API_URL}/${e.example}`} target="_blank" rel="noopener"
                          className="font-mono text-[14px] text-[var(--tungsten)] underline-offset-4 [overflow-wrap:anywhere] hover:underline">/{e.path}</a>
                      </dt>
                      <dd className="mt-1.5 text-[15px] leading-relaxed">
                        {e.desc}
                        {e.columns && <span className="mt-1 block text-[14px] text-[var(--dust)]">Columns: {e.columns.join(', ')}.</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </Section>

          <Section id="reading" title="Reading the data">
            <dl className="mt-3 divide-y divide-[var(--line-lo)]">
              {API_NOTES.map((n) => (
                <div key={n.term} className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
                  <dt className="text-[15px] font-bold">{n.term}</dt>
                  <dd className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">{n.text}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="rules" title="Rules of use">
            <ul className="mt-5 list-disc space-y-2.5 pl-5 text-[15.5px] leading-relaxed marker:text-[var(--tungsten)]">
              {API_RULES.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <h3 className="mb-3 mt-8 text-[19px] font-bold">Credit line</h3>
            <div className="[&_pre]:whitespace-pre-wrap"><Code text={API_CREDIT} label="the credit line" /></div>
            <p className="mt-4 text-[15px]"><Link to="/sources" className="text-[var(--tungsten)] underline underline-offset-4">Sources and attribution</Link> has the terms each source sets.</p>
          </Section>
        </article>
        <nav aria-label="On this page" className="hidden lg:block lg:pt-3">
          <ul className="sticky top-28 space-y-2">
            {SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} className="text-[14px] font-semibold hover:text-[var(--tungsten)]">{s.label}</a></li>)}
          </ul>
        </nav>
      </div>
    </main>
  )
}
