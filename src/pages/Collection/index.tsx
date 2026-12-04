import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import type { CollectionData } from '@/services/intelligenceEngine'
import { formatRuntime } from '@/services/catalog'
import { Poster } from '@/components/ui/Poster'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

export function CollectionPage() {
  const { id } = useParams<{ id: string }>()
  const [col, setCol] = useState<CollectionData | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')

  useDocumentMeta({ title: col ? col.name : 'Collection', description: col?.description })

  useEffect(() => {
    if (!id) return
    setState('loading')
    fetch(`/data/v1/collections/${id}.json`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<CollectionData> })
      .then((c) => { setCol(c); setState('ready') })
      .catch(() => setState('missing'))
  }, [id])

  if (state === 'loading') return <main className="pt-32 shell min-h-screen"><div className="skeleton h-14 w-1/2" /></main>

  if (state === 'missing' || !col) {
    return (
      <main className="pt-40 pb-20 min-h-screen shell text-center">
        <p className="font-display font-black text-5xl">This collection doesn't exist</p>
        <Link to="/discover" className="btn btn-primary mt-8">Browse all films</Link>
      </main>
    )
  }

  return (
    <main className="page-enter pt-[calc(var(--header-h)+40px)] min-h-screen">
      <div className="shell max-w-[1000px]">
        <h1 className="font-display font-black text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.9]">{col.name}</h1>
        {col.tagline && <p className="font-display font-bold text-2xl text-[var(--tungsten)] mt-3">{col.tagline}</p>}
        {col.description && <p className="mt-4 text-[17px] leading-[1.7] max-w-[68ch] text-[var(--dust)]">{col.description}</p>}
        <p className="mt-4 text-[14px] flex gap-5 tabular">
          <span>{col.contentCount} films</span>
          {col.averageRating ? <span>★ {col.averageRating.toFixed(1)} average</span> : null}
          {col.totalRuntime ? <span>{formatRuntime(col.totalRuntime)} total</span> : null}
        </p>
        <ol className="mt-10 grid gap-1">
          {col.parts.map((p, i) => (
            <li key={p.contentId} className="wide-card">
              <span className="font-display font-extrabold text-[28px] leading-none w-9 shrink-0 self-center text-right text-[var(--dim)] tabular">{i + 1}</span>
              <span className="wc-thumb"><Poster src={p.posterPath} title={p.title} className="w-full h-full object-cover" /></span>
              <Link to={`/search?q=${encodeURIComponent(p.title)}`} className="flex-1 self-center after:absolute after:inset-0 after:content-['']">
                <span className="wc-title block font-semibold">{p.title}</span>
                <span className="block text-[13px] text-[var(--dust)] tabular">{p.year}{p.rating ? `   ★ ${p.rating.toFixed(1)}` : ''}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </main>
  )
}
