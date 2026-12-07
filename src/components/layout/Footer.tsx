import { Link } from 'react-router-dom'
import { Logo } from '@/components/layout/Logo'

const POLICIES = [
  { label: 'About', href: '/about' },
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Sources', href: '/sources' },
  { label: 'Disclaimer', href: '/disclaimer' },
  { label: 'Corrections', href: '/corrections' },
  { label: 'Accessibility', href: '/accessibility' },
  { label: 'Contact', href: '/contact' },
]

const LINKS = [
  { label: 'Top 250', href: '/top' },
  { label: 'Browse all films', href: '/discover' },
  { label: 'Watchlist', href: '/watchlist' },
  { label: 'Developer data', href: '/developers' },
]

export function Footer() {
  return (
    <footer className="mt-24 border-t border-[var(--line-lo)] bg-[var(--screen)]">
      <div className="shell py-12 grid gap-10 md:grid-cols-[1.2fr_1fr_1.4fr]">
        <div>
          <Logo />
          <p className="mt-4 text-[14px] text-[var(--dust)] max-w-xs">
            Ratings, rankings and where to watch for 50,000 films. A project by{' '}
            <a href="https://dhurta.org" target="_blank" rel="noopener noreferrer" className="text-[var(--light)] underline decoration-[var(--tungsten)] underline-offset-4 hover:text-[var(--tungsten)]">Dhurta.org</a>.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 md:grid-cols-1 gap-2.5">
            {LINKS.map((l) => (
              <li key={l.href}><Link to={l.href} className="text-[14px] font-semibold hover:text-[var(--tungsten)] transition-colors">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="text-[13px] text-[var(--dust)] space-y-3">
          <p>Ratings and vote counts come from IMDb datasets. Posters, cast photos, trailers and plot summaries come from TMDB. Where-to-watch data is provided by JustWatch through TMDB.</p>
          <p>This product uses the TMDB API but is not endorsed or certified by TMDB. MOVI.GURU is not affiliated with any studio or streaming service.</p>
        </div>
      </div>
      <div className="border-t border-[var(--line-lo)]">
        <div className="shell py-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="text-[12.5px] text-[var(--dim)]">© {new Date().getFullYear()} MOVI.GURU, a free, non-commercial project by Dhurta.org</p>
          <nav aria-label="Policies">
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
              {POLICIES.map((l) => (
                <li key={l.href}><Link to={l.href} className="text-[12.5px] text-[var(--dust)] hover:text-[var(--tungsten)] transition-colors">{l.label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  )
}
