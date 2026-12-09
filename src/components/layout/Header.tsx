import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X, Search, Bookmark, Sun, Moon, Globe } from 'lucide-react'
import { SearchBar } from '@/components/search/SearchBar'
import { Logo } from '@/components/layout/Logo'
import { usePreferences } from '@/hooks/usePreferences'
import { DECADES, GENRE_ORDER, MOODS, genreLabel } from '@/services/catalog'
import type { Market } from '@/types'
import { GLOBAL } from '@/services/detectRegion'

const FLAGS: Record<string, string> = { IN: '🇮🇳', US: '🇺🇸', GB: '🇬🇧', JP: '🇯🇵', KR: '🇰🇷', AU: '🇦🇺' }

const CHARTS = [
  { label: 'Top 250 films', href: '/top' },
  { label: 'Top 250 series', href: '/top/tv' },
  { label: 'TV series', href: '/tv' },
  { label: 'Most voted', href: '/discover?sort=popular' },
  { label: 'Newest releases', href: '/discover?sort=newest' },
  { label: 'Highest rated', href: '/discover?sort=rating' },
  { label: 'Film series', href: '/collections' },
  { label: 'Your watchlist', href: '/watchlist' },
]

function MegaMenu({ onClose }: { onClose: () => void }) {
  return (
    <div className="pop-enter absolute left-0 right-0 top-full border-b border-[var(--line)] bg-[var(--screen)] shadow-[0_30px_60px_rgba(0,0,0,0.5)] max-h-[calc(100vh-var(--header-h))] overflow-y-auto">
      <div className="shell py-8 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1fr_2fr_1fr_1.2fr]">
        <nav aria-label="Charts">
          <h3 className="font-display font-extrabold text-xl text-[var(--tungsten)] mb-3">Charts</h3>
          <ul className="space-y-2">
            {CHARTS.map((c) => (
              <li key={c.href}><Link to={c.href} onClick={onClose} className="text-[15px] hover:text-[var(--tungsten)] transition-colors">{c.label}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Genres">
          <h3 className="font-display font-extrabold text-xl text-[var(--tungsten)] mb-3">Genres</h3>
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2">
            {GENRE_ORDER.map((g) => (
              <li key={g}><Link to={`/discover?genre=${encodeURIComponent(g)}`} onClick={onClose} className="text-[15px] hover:text-[var(--tungsten)] transition-colors">{genreLabel(g)}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Decades">
          <h3 className="font-display font-extrabold text-xl text-[var(--tungsten)] mb-3">Decades</h3>
          <ul className="grid grid-cols-2 lg:grid-cols-1 gap-y-2">
            {DECADES.map((d) => (
              <li key={d.id}><Link to={`/discover?decade=${d.id}`} onClick={onClose} className="text-[15px] hover:text-[var(--tungsten)] transition-colors">{d.label}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Moods">
          <h3 className="font-display font-extrabold text-xl text-[var(--tungsten)] mb-3">Moods</h3>
          <ul className="space-y-2">
            {MOODS.map((m) => (
              <li key={m.id}><Link to={`/discover?mood=${m.id}`} onClick={onClose} className="text-[15px] hover:text-[var(--tungsten)] transition-colors">{m.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}

export function Header({ markets }: { markets: Market[] }) {
  const { pathname, search } = useLocation()
  const { prefs, setPrefs } = usePreferences()
  const isGlobal = prefs.market === GLOBAL
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false)
  const [mobileSearch, setMobileSearch] = useState(false)
  const [marketOpen, setMarketOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const overHero = (pathname === '/' || pathname.startsWith('/movie/') || /^\/tv\/\d/.test(pathname)) && !scrolled && !menu

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => { setMenu(false); setMobileSearch(false); setMarketOpen(false) }, [pathname, search])

  useEffect(() => {
    if (!menu && !marketOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setMarketOpen(false) } }
    const onClick = (e: MouseEvent) => { if (!headerRef.current?.contains(e.target as Node)) { setMenu(false); setMarketOpen(false) } }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClick)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onClick) }
  }, [menu, marketOpen])

  const dark = prefs.theme !== 'light'
  const iconBtn = 'h-10 min-w-10 px-2.5 shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition-colors hover:bg-[var(--seat)]'

  return (
    <header
      ref={headerRef}
      className={`fixed top-0 inset-x-0 z-40 transition-[background,border-color,backdrop-filter] duration-300 border-b
        ${overHero ? 'bg-gradient-to-b from-black/60 to-transparent border-transparent text-[#F4EFE6]' : 'bg-[var(--veil)] backdrop-blur-xl border-[var(--line-lo)]'}`}
    >
      <div className="shell h-[var(--header-h)] flex items-center gap-2 sm:gap-3">
        <Link to="/" className="shrink-0 mr-1" aria-label="MOVI.GURU home"><Logo /></Link>

        <button onClick={() => setMenu((v) => !v)} className={`${iconBtn} inline-flex`} aria-expanded={menu} aria-label="Browse categories">
          {menu ? <X size={20} /> : <Menu size={20} />}
          <span className="hidden md:inline">Menu</span>
        </button>

        <div className="hidden md:block flex-1 max-w-2xl mx-2">
          <SearchBar hotkey />
        </div>
        <div className="flex-1 md:hidden" />

        <button onClick={() => setMobileSearch((v) => !v)} className={`${iconBtn} inline-flex md:hidden`} aria-label="Search">
          <Search size={19} />
        </button>

        <Link to="/tv" className={`${iconBtn} hidden lg:inline-flex`}>Series</Link>
        <Link to="/top" className={`${iconBtn} hidden lg:inline-flex`}>Top 250</Link>

        <Link to="/watchlist" className={`${iconBtn} inline-flex relative`} aria-label={`Watchlist, ${prefs.watchlist.length} titles`}>
          <Bookmark size={18} className={prefs.watchlist.length ? 'fill-current' : ''} />
          <span className="hidden lg:inline">Watchlist</span>
          {prefs.watchlist.length > 0 && (
            <span key={prefs.watchlist.length} className="pop-enter min-w-5 h-5 px-1.5 rounded-full grid place-items-center text-[11px] font-bold bg-[var(--tungsten)] text-[var(--tungsten-ink)] tabular">
              {prefs.watchlist.length}
            </span>
          )}
        </Link>

        <div className="relative hidden sm:block">
          <button onClick={() => setMarketOpen((v) => !v)} className={`${iconBtn} inline-flex`} aria-expanded={marketOpen} aria-label={`Country: ${isGlobal ? "Global" : prefs.market}`}>
            <Globe size={17} /> <span className="tabular">{isGlobal ? "Global" : prefs.market}</span>
          </button>
          {marketOpen && (
            <div className="pop-enter absolute right-0 top-full mt-2 w-56 p-1.5 rounded-[var(--r-panel)] border border-[var(--line)] bg-[var(--screen)] text-[var(--light)] shadow-[0_24px_60px_rgba(0,0,0,0.5)]" role="menu">
              <p className="px-3 py-2 text-[12px] text-[var(--dust)]">Show streaming options for</p>
              {[{ id: GLOBAL, name: "Global (no country)" }, ...markets].map((m) => (
                <button
                  key={m.id}
                  role="menuitemradio"
                  aria-checked={prefs.market === m.id}
                  onClick={() => { setPrefs({ market: m.id, marketPicked: true }); setMarketOpen(false) }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[14px] text-left transition-colors hover:bg-[var(--seat)] ${prefs.market === m.id ? 'text-[var(--tungsten)] font-semibold' : ''}`}
                >
                  <span>{FLAGS[m.id] ?? '🌐'}</span> {m.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <button onClick={() => setPrefs({ theme: dark ? 'light' : 'dark' })} className={`${iconBtn} inline-flex`} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {mobileSearch && (
        <div className="md:hidden shell pb-3 pop-enter text-[var(--light)]">
          <SearchBar autoFocus />
        </div>
      )}

      {menu && <div className="text-[var(--light)]"><MegaMenu onClose={() => setMenu(false)} /></div>}
    </header>
  )
}
