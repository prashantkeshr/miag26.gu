import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import type { Person } from '@/types'
import { loadPerson } from '@/services/dataLoader'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

const ROLE: Record<string, string> = {
  director: 'Director', writer: 'Writer', actor: 'Actor', producer: 'Producer', composer: 'Composer',
  cinematographer: 'Cinematographer', editor: 'Editor', other: 'Crew',
}

export function PersonPage() {
  const { id } = useParams<{ id: string }>()
  const [person, setPerson] = useState<Person | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useDocumentMeta({ title: person?.name ?? 'Person', description: person?.biography?.slice(0, 160) })

  useEffect(() => {
    if (!id) return
    setState('loading')
    loadPerson(id).then((p) => { setPerson(p); setState('ready') }).catch(() => setState('missing'))
  }, [id])

  if (state === 'loading') {
    return <main className="pt-32 shell min-h-screen"><div className="skeleton w-28 h-28 !rounded-full" /><div className="skeleton h-12 w-1/2 mt-6" /></main>
  }

  if (state === 'missing' || !person) {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">We don't have a profile for this person yet</p>
        <p className="text-[var(--dust)] mt-3">Search their name to see the films they appear in.</p>
        <Link to="/discover" className="btn btn-primary mt-8">Browse all films</Link>
      </main>
    )
  }

  const imdb = person.externalIds?.find((e) => e.source === 'imdb')
  const initials = person.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <main className="page-enter pt-[calc(var(--header-h)+40px)] min-h-screen">
      <div className="shell max-w-[1000px]">
        <div className="flex items-center gap-6 sm:gap-8">
          <span className="w-24 h-24 sm:w-32 sm:h-32 rounded-full grid place-items-center shrink-0 font-display font-black text-4xl bg-[var(--tungsten)] text-[var(--tungsten-ink)]">{initials}</span>
          <div className="min-w-0">
            <h1 className="font-display font-black text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.9]">{person.name}</h1>
            <p className="text-[var(--dust)] mt-2 flex flex-wrap gap-x-4">
              {[...new Set(person.knownFor ?? [])].map((r) => <span key={r}>{ROLE[r] ?? r}</span>)}
              {person.birthday && <span>Born {person.birthday.split('-')[0]}</span>}
              {person.birthplace && <span>{person.birthplace}</span>}
            </p>
            {imdb?.url && <a href={imdb.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--tungsten)]">Open on IMDb <ExternalLink size={14} /></a>}
          </div>
        </div>

        {person.biography && <p className="mt-10 text-[17px] leading-[1.7] max-w-[68ch]">{person.biography}</p>}

        {person.roles?.length ? (
          <section className="mt-14">
            <h2 className="section-title mb-5">Known for</h2>
            <ul className="border-t border-[var(--line-lo)]">
              {person.roles.map((r) => (
                <li key={`${r.contentId}-${r.role}`} className="flex items-baseline gap-4 py-3.5 border-b border-[var(--line-lo)]">
                  <span className="w-12 text-[var(--dust)] tabular shrink-0">{r.year}</span>
                  <Link to={`/search?q=${encodeURIComponent(r.contentTitle)}`} className="font-semibold hover:text-[var(--tungsten)] flex-1">{r.contentTitle}</Link>
                  <span className="text-[13.5px] text-[var(--dust)]">{r.character ? `as ${r.character}` : ROLE[r.role]}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  )
}
