import { Link, useLocation } from 'react-router-dom'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { LEGAL_PAGES, legalPage } from '@/seo/legal'
import { pageMeta } from '@/seo/meta'
import { breadcrumbLd } from '@/seo/jsonld'

const fmt = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

/** Privacy, terms, about, sources, disclaimer, corrections, accessibility, contact — text from src/seo/legal.ts */
export function LegalPage() {
  const { pathname } = useLocation()
  const page = legalPage(pathname.replace(/\/$/, ''))!
  const meta = pageMeta(page.title, page.description)
  useDocumentMeta({
    ...meta,
    jsonLd: breadcrumbLd([{ name: 'Home', url: '/' }, { name: page.title, url: page.path }]),
  })

  useReleaseStatic(!!page)
  return (
    <main className="shell pt-28 pb-16 page-enter">
      <div className="grid gap-12 lg:grid-cols-[1fr_15rem]">
        <article className="max-w-[68ch]">
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.4rem)] font-extrabold leading-[0.95] tracking-tight">{page.title}</h1>
          <p className="mt-3 text-[13px] text-[var(--dim)]">Last updated {fmt(page.updated)}</p>
          {page.sections.map((s) => (
            <section key={s.heading} className="mt-9">
              <h2 className="text-[19px] font-bold">{s.heading}</h2>
              {s.paragraphs.map((p) => <p key={p} className="mt-3 text-[15.5px] leading-relaxed text-[var(--light)]/90">{p}</p>)}
              {s.list && (
                <ul className="mt-3 space-y-2 list-disc pl-5 text-[15.5px] leading-relaxed marker:text-[var(--tungsten)]">
                  {s.list.map((li) => <li key={li}>{li}</li>)}
                </ul>
              )}
            </section>
          ))}
        </article>
        <nav aria-label="Policies" className="lg:pt-3">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1.5 lg:sticky lg:top-28">
            {LEGAL_PAGES.map((p) => (
              <li key={p.path}>
                <Link to={p.path} aria-current={p.path === page.path ? 'page' : undefined}
                  className="text-[14px] font-semibold hover:text-[var(--tungsten)] aria-[current=page]:text-[var(--tungsten)]">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  )
}
