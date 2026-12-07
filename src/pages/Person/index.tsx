import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import type { PersonBio, PersonRecord, PersonRole, PersonSeriesRecord, SearchIndexEntry } from '@/types'
import { loadPerson, loadPersonBio, loadPersonSeries } from '@/services/dataLoader'
import { byIds, formatVotes, posterAt, titleHref, yearSpan } from '@/services/catalog'
import { Rail } from '@/components/content/Rail'
import { PosterCard } from '@/components/content/PosterCard'
import { Avatar } from '@/components/ui/Avatar'
import { Poster } from '@/components/ui/Poster'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { useCatalogVersion } from '@/hooks/useCatalogVersion'
import { personLead } from '@/seo/facts'
import { personMeta } from '@/seo/meta'
import { breadcrumbLd, personLd } from '@/seo/jsonld'

/** Film roles, plus 'tv' for every series credit (cast or crew) */
type Role = PersonRole['role'] | 'tv'

const TAB: Partial<Record<Role, string>> = {
  actor: 'Acting', director: 'Directing', writer: 'Writing', composer: 'Music', cinematographer: 'Cinematography', tv: 'TV series',
}
const SERIES_JOB: Record<string, string> = {
  creator: 'Creator', director: 'Director', writer: 'Writer', producer: 'Executive producer', composer: 'Music', cinematographer: 'Cinematography',
}
const PROFESSION: Record<string, string> = {
  actor: 'Actor', actress: 'Actress', director: 'Director', writer: 'Writer', producer: 'Producer',
  composer: 'Composer', cinematographer: 'Cinematographer', editor: 'Editor',
}

const formatDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

interface Credit { film: SearchIndexEntry; role: Role; character?: string; episodes?: number }

export function PersonPage() {
  const { id } = useParams<{ id: string }>()
  const [person, setPerson] = useState<PersonRecord | null>(null)
  const [tv, setTv] = useState<PersonSeriesRecord | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [tab, setTab] = useState<Role | null>(null)
  const [bio, setBio] = useState<PersonBio | null>(null)
  const [bioOpen, setBioOpen] = useState(false)
  const v = useCatalogVersion()

  useEffect(() => {
    if (!id) return
    let alive = true
    setState('loading')
    setTab(null)
    setBio(null)
    setBioOpen(false)
    loadPersonBio(id).then((b) => { if (alive) setBio(b) })
    // Someone known only for series has no film record: build one from their series credits
    Promise.all([loadPerson(id).catch(() => null), loadPersonSeries(id)]).then(([p, s]) => {
      if (!alive) return
      setTv(s)
      if (p) setPerson(p)
      else if (s) setPerson({ id, name: s.name, photo: s.photo ?? undefined, credits: [] })
      setState(p || s ? 'ready' : 'missing')
    })
    return () => { alive = false }
  }, [id])

  const credits = useMemo<Credit[]>(() => {
    if (!person) return []
    const films = new Map(byIds(person.credits.map((c) => c[0])).map((f) => [f.id, f]))
    const filmCredits: Credit[] = person.credits
      .map(([cid, role, character]) => ({ film: films.get(cid)!, role: role as Role, character }))
      .filter((c) => c.film)
    if (!tv) return filmCredits
    // One row per series: a person can act in and direct the same show
    const shows = new Map(byIds(tv.credits.map((c) => `TV-${c[0]}`)).map((f) => [f.id, f]))
    const merged = new Map<string, Credit>()
    for (const [tid, role, character, episodes] of tv.credits) {
      const film = shows.get(`TV-${tid}`)
      if (!film) continue
      const label = role === 'cast' ? (character ? `as ${character}` : '') : SERIES_JOB[role] ?? character ?? ''
      const prev = merged.get(film.id)
      if (prev) {
        if (label) prev.character = prev.character ? `${prev.character}; ${label}` : label
        prev.episodes = Math.max(prev.episodes ?? 0, episodes)
      } else merged.set(film.id, { film, role: 'tv', character: label || undefined, episodes })
    }
    return [...filmCredits, ...merged.values()]
  }, [person, tv, v])

  const roles = useMemo(() => {
    const counts = new Map<Role, number>()
    for (const c of credits) counts.set(c.role, (counts.get(c.role) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [credits])

  const knownFor = useMemo(() => {
    const seen = new Set<string>()
    return [...credits].sort((a, b) => (b.film.popularity ?? 0) - (a.film.popularity ?? 0))
      .filter((c) => !seen.has(c.film.id) && seen.add(c.film.id))
      .slice(0, 16).map((c) => c.film)
  }, [credits])

  const activeTab = tab ?? roles[0]?.[0] ?? null
  const rows = useMemo(
    () => credits.filter((c) => c.role === activeTab).sort((a, b) => (b.film.year ?? 0) - (a.film.year ?? 0)),
    [credits, activeTab],
  )

  const films = new Set(credits.filter((c) => c.role !== 'tv').map((c) => c.film.id)).size
  const series = credits.filter((c) => c.role === 'tv').length
  const rated = knownFor.filter((f) => f.rating)
  const avg = rated.length ? rated.reduce((s, f) => s + (f.rating ?? 0), 0) / rated.length : 0
  const top = knownFor[0]
  const imdbUrl = person?.id.startsWith('nm') ? `https://www.imdb.com/name/${person.id}/` : undefined
  const tmdbUrl = person?.id.startsWith('t') ? `https://www.themoviedb.org/person/${person.id.slice(1)}` : undefined
  // Lead with what they do most in this catalogue, then IMDb's other listed professions
  const professions = [...new Set([
    ...roles.map(([r]) => (r === 'actor' ? 'Actor' : PROFESSION[r])),
    ...(tv?.credits.some((c) => c[1] === 'cast') ? ['Actor'] : []),
    ...(tv?.credits.some((c) => c[1] === 'creator') ? ['Creator'] : []),
    ...(person?.professions ?? []).map((p) => PROFESSION[p]),
  ].filter(Boolean))].slice(0, 3)
  const lifespan = person?.born ? `${person.born}${person.died ? `–${person.died}` : ''}` : null
  const born = bio?.birthday ? formatDate(bio.birthday) : null
  const died = bio?.deathday ? formatDate(bio.deathday) : null
  const longBio = (bio?.bio?.length ?? 0) > 520

  const meta = person ? personMeta(person, knownFor) : null
  useDocumentMeta({
    title: meta?.title ?? (state === 'missing' ? 'Person not found' : 'Loading'),
    noindex: state === 'missing',
    description: meta?.description,
    type: 'article',
    jsonLd: person ? [personLd(person), breadcrumbLd([{ name: 'Home', url: '/' }, { name: person.name, url: `/person/${person.id}` }])] : null,
  })

  useReleaseStatic(state === 'ready', state === 'missing')
  if (state === 'loading') {
    return (
      <main className="pt-[calc(var(--header-h)+40px)] shell min-h-screen flex gap-8 items-end">
        <div className="skeleton w-[160px] aspect-[2/3]" />
        <div className="flex-1 space-y-4"><div className="skeleton h-14 w-1/2" /><div className="skeleton h-5 w-1/3" /></div>
      </main>
    )
  }

  if (state === 'missing' || !person) {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">We don't have a profile for this person</p>
        <p className="text-[var(--dust)] mt-3">They may only appear in titles outside our catalogue of 50,000 films and 10,000 series.</p>
        <Link to="/discover" className="btn btn-primary mt-8">Browse all films</Link>
      </main>
    )
  }

  return (
    <main className="page-enter">
      {/* Header: portrait over a blurred still from their best-known film */}
      <section className="relative overflow-hidden pt-[calc(var(--header-h)+48px)] pb-12">
        {top?.posterPath && (
          <img src={posterAt(top.posterPath, 'w185')} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-25" />
        )}
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--velvet)_5%,transparent_100%)]" />
        <div className="shell relative flex flex-col sm:flex-row gap-8 sm:items-end">
          {person.photo ? (
            <span className="w-[150px] sm:w-[200px] aspect-[2/3] shrink-0 rounded-[var(--r-poster)] overflow-hidden shadow-[0_30px_60px_-10px_rgba(0,0,0,0.8)] swap-enter">
              <Avatar name={person.name} path={person.photo} size="h632" className="!rounded-none w-full h-full text-5xl" />
            </span>
          ) : (
            <Avatar name={person.name} className="w-32 h-32 sm:w-40 sm:h-40 text-5xl !bg-[var(--tungsten)] !text-[var(--tungsten-ink)] swap-enter" />
          )}
          <div className="min-w-0 swap-enter" style={{ animationDelay: '80ms' }}>
            <h1 className="font-display font-black uppercase leading-[0.88] text-[clamp(2.8rem,7vw,5.6rem)] [text-wrap:balance]">{person.name}</h1>
            {knownFor.length > 0 && <p className="mt-3 max-w-[62ch] text-[15.5px] leading-relaxed">{personLead(person, knownFor)}</p>}
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-[var(--dust)]">
              {professions.map((p) => <span key={p}>{p}</span>)}
              {born ? <span className="tabular">Born {born}{bio?.birthplace ? ` in ${bio.birthplace}` : ''}</span>
                : lifespan && <span className="tabular">{person.died ? lifespan : `Born ${person.born}`}</span>}
              {died && <span className="tabular">Died {died}</span>}
            </p>
            <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
              {(films > 0 || !series) && (
                <div>
                  <dt className="text-[12px] font-semibold text-[var(--dust)]">Films in catalogue</dt>
                  <dd className="font-display font-black text-[40px] leading-none tabular mt-1">{films}</dd>
                </div>
              )}
              {series > 0 && (
                <div>
                  <dt className="text-[12px] font-semibold text-[var(--dust)]">TV series</dt>
                  <dd className="font-display font-black text-[40px] leading-none tabular mt-1">{series}</dd>
                </div>
              )}
              {avg > 0 && (
                <div>
                  <dt className="text-[12px] font-semibold text-[var(--dust)]">Average IMDb rating</dt>
                  <dd className="font-display font-black text-[40px] leading-none tabular mt-1"><span className="text-[var(--tungsten)] text-2xl align-middle mr-1">★</span>{avg.toFixed(1)}</dd>
                </div>
              )}
            </dl>
            {(imdbUrl || tmdbUrl) && (
              <a href={imdbUrl ?? tmdbUrl} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4">
                Open on {imdbUrl ? 'IMDb' : 'TMDB'} <ExternalLink size={14} />
              </a>
            )}
          </div>
        </div>
      </section>

      {bio?.bio && (
        <section className="shell mt-4 mb-10">
          <h2 className="section-title mb-4">Biography</h2>
          <div className="max-w-[68ch]">
            <p id="bio" className={`text-[16.5px] leading-[1.75] whitespace-pre-line ${longBio && !bioOpen ? 'line-clamp-5' : ''}`}>{bio.bio}</p>
            {longBio && (
              <button className="mt-3 text-[14px] font-semibold text-[var(--tungsten)] hover:underline underline-offset-4" aria-expanded={bioOpen} aria-controls="bio" onClick={() => setBioOpen((o) => !o)}>
                {bioOpen ? 'Show less' : 'Read more'}
              </button>
            )}
            <p className="mt-3 text-[12.5px] text-[var(--dim)]">Biography from TMDB</p>
          </div>
        </section>
      )}

      {knownFor.length > 0 && (
        <section className="shell mt-6">
          <h2 className="section-title mb-6">Known for</h2>
          <Rail itemWidth="clamp(140px, 42vw, 186px)" label={`${person.name} is known for`}>
            {knownFor.map((f) => <PosterCard key={f.id} item={f} />)}
          </Rail>
        </section>
      )}

      {roles.length > 0 && (
        <section className="shell max-w-[1000px] mt-16">
          <h2 className="section-title mb-5">{films ? 'Filmography' : 'Series'}</h2>
          {roles.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 mb-5 [scrollbar-width:none]" role="toolbar" aria-label="Filter by role">
              {roles.map(([r, n]) => (
                <button key={r} className="chip" aria-pressed={r === activeTab} onClick={() => setTab(r)}>
                  {TAB[r] ?? r} <span className="tabular opacity-60 ml-1">{n}</span>
                </button>
              ))}
            </div>
          )}
          <ol key={activeTab} className="swap-enter border-t border-[var(--line-lo)]">
            {rows.map(({ film, character, episodes }) => (
              <li key={`${film.id}-${character ?? ''}`} className="group relative flex items-center gap-4 py-2.5 border-b border-[var(--line-lo)] transition-colors hover:bg-[var(--screen)]">
                <span className={`${activeTab === 'tv' ? 'w-[5.5rem]' : 'w-12'} text-[var(--dust)] tabular shrink-0 text-right`}>{activeTab === 'tv' ? yearSpan(film) : film.year}</span>
                <span className="w-9 aspect-[2/3] rounded-[3px] overflow-hidden shrink-0 transition-transform duration-300 group-hover:scale-110">
                  <Poster src={film.posterPath} title={film.title} size="w92" className="w-full h-full object-cover" />
                </span>
                <span className="flex-1 min-w-0">
                  <Link to={titleHref(film)} className="block font-semibold truncate group-hover:text-[var(--tungsten)] transition-colors after:absolute after:inset-0 after:content-['']">{film.title}</Link>
                  {character && <span className="block text-[13.5px] text-[var(--dust)] truncate">{activeTab === 'tv' ? character : `as ${character}`}</span>}
                  {episodes ? <span className="block text-[12.5px] text-[var(--dim)] tabular">{episodes} {episodes === 1 ? 'episode' : 'episodes'}</span> : null}
                </span>
                {film.rating ? (
                  <span className="text-[14px] tabular shrink-0 pr-2"><span className="text-[var(--tungsten)]">★</span> {film.rating.toFixed(1)}
                    <span className="text-[var(--dim)] ml-1.5 hidden sm:inline">{formatVotes(film.popularity)}</span></span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  )
}
