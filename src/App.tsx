import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { PosterCardSkeleton } from '@/components/content/PosterCard'
import { loadSearchPart, loadMarkets, loadSeriesIndex, loadStreaming } from '@/services/dataLoader'
import { setMarket, setStreamingHere } from '@/services/regional'
import { GLOBAL } from '@/services/detectRegion'
import { showingStatic, staticMode } from '@/app/staticHandoff'
import { useReleaseStatic } from '@/hooks/useReleaseStatic'
import { initSearchEngine, extendSearchEngine, addSeries, markCatalogComplete } from '@/services/searchEngine'
import { useThemeSync, usePreferences } from '@/hooks/usePreferences'
import type { Market } from '@/types'

const HomePage = lazy(() => import('@/pages/Home').then((m) => ({ default: m.HomePage })))
const BrowsePage = lazy(() => import('@/pages/Browse').then((m) => ({ default: m.BrowsePage })))
const TopPage = lazy(() => import('@/pages/Top').then((m) => ({ default: m.TopPage })))
const SeriesPage = lazy(() => import('@/pages/Series').then((m) => ({ default: m.SeriesPage })))
const MoviePage = lazy(() => import('@/pages/Movie').then((m) => ({ default: m.MoviePage })))
const WatchlistPage = lazy(() => import('@/pages/Watchlist').then((m) => ({ default: m.WatchlistPage })))
const PersonPage = lazy(() => import('@/pages/Person').then((m) => ({ default: m.PersonPage })))
const CollectionPage = lazy(() => import('@/pages/Collection').then((m) => ({ default: m.CollectionPage })))
const CollectionsPage = lazy(() => import('@/pages/Collection').then((m) => ({ default: m.CollectionsPage })))
const DevelopersPage = lazy(() => import('@/pages/Developers').then((m) => ({ default: m.DevelopersPage })))
const LegalPage = lazy(() => import('@/pages/Legal').then((m) => ({ default: m.LegalPage })))
const HubPage = lazy(() => import('@/pages/Hub').then((m) => ({ default: m.HubPage })))

function PageLoader() {
  return (
    <main className="pt-[calc(var(--header-h)+32px)] shell min-h-screen">
      <div className="skeleton h-14 w-1/3" />
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 mt-10">
        {Array.from({ length: 12 }).map((_, i) => <PosterCardSkeleton key={i} />)}
      </div>
    </main>
  )
}

function NotFoundPage() {
  return (
    <main className="pt-40 pb-20 min-h-[70vh] shell text-center">
      <p className="font-display font-black text-[clamp(6rem,18vw,12rem)] leading-none text-[var(--tungsten)]">404</p>
      <p className="font-display font-extrabold text-3xl mt-2">This reel is missing</p>
      <p className="text-[var(--dust)] mt-2">The page you're after doesn't exist or has moved.</p>
      <Link to="/" className="btn btn-primary mt-8">Go to the home page</Link>
    </main>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  // Never move a reader who is still scrolling the prerendered page
  useEffect(() => { if (!showingStatic()) window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])
  return null
}

function AppShell() {
  const [markets, setMarkets] = useState<Market[]>([])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  useThemeSync()
  const { prefs } = usePreferences()

  // Rankings lean toward the reader's country and what streams there
  useEffect(() => {
    const m = prefs.market
    setMarket(m)
    // the global mode has no country, so no streaming lift
    if (m === GLOBAL) setStreamingHere(m, new Set())
    else loadStreaming(m, 'all').then((p) => setStreamingHere(m, new Set(Object.values(p).flat())))
  }, [prefs.market])

  useEffect(() => {
    loadMarkets().then(setMarkets).catch(() => {})
    // Start on the 8,000 most-voted films, then fold in the other 42,000 in the background
    loadSearchPart('core')
      .then((core) => {
        initSearchEngine(core)
        loadSearchPart('rest').then(extendSearchEngine).catch((e) => console.error('Failed to load the full catalogue:', e))
          // Series after the films, so they never delay the first page
          .finally(() => loadSeriesIndex().then(addSeries).catch((e) => console.error('Failed to load series:', e)).finally(markCatalogComplete))
      })
      .catch((e) => { console.error('Failed to load the catalogue:', e); initSearchEngine([]); markCatalogComplete(); setFailed(true) })
      .finally(() => setReady(true))
  }, [])

  // Pages that aren't film/series/person/list/policy pages are released by the shell once the index is in
  // (a film, series, list or policy page releases itself, so a failed index only holds the pages built from it)
  const shellReleases = staticMode() === 'app'
  useReleaseStatic(ready && shellReleases, failed && shellReleases)

  // The film index is ~400 KB: only pages built from it wait for it. A film, series, list or policy page
  // loads its own small file and shows as soon as that arrives, which matters on slow connections.
  const needsIndex = (page: ReactNode) => (ready ? page : <PageLoader />)

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] btn btn-primary">Skip to content</a>
      <ScrollToTop />
      <Header markets={markets} />
      <div id="main">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={needsIndex(<HomePage />)} />
            <Route path="/discover" element={needsIndex(<BrowsePage />)} />
            <Route path="/search" element={needsIndex(<BrowsePage />)} />
            <Route path="/top" element={needsIndex(<TopPage />)} />
            <Route path="/top/tv" element={needsIndex(<TopPage key="tv" kind="tv" />)} />
            <Route path="/movie/:id" element={<MoviePage />} />
            <Route path="/tv/:id" element={<SeriesPage />} />
            <Route path="/tv" element={needsIndex(<BrowsePage kind="tv" />)} />
            <Route path="/watchlist" element={needsIndex(<WatchlistPage />)} />
            <Route path="/person/:id" element={needsIndex(<PersonPage />)} />
            <Route path="/collection/:id" element={needsIndex(<CollectionPage />)} />
            <Route path="/collections" element={needsIndex(<CollectionsPage />)} />
            <Route path="/developers" element={<DevelopersPage />} />
            <Route path="/language/:slug" element={<HubPage />} />
            <Route path="/language/:slug/:y" element={<HubPage />} />
            <Route path="/genre/:slug" element={<HubPage />} />
            <Route path="/genre/:slug/:lang" element={<HubPage />} />
            <Route path="/year/:y" element={<HubPage />} />
            <Route path="/decade/:d" element={<HubPage />} />
            <Route path="/streaming/:slug" element={<HubPage />} />
            <Route path="/streaming/:slug/:lang" element={<HubPage />} />
            <Route path="/tv/language/:slug" element={<HubPage />} />
            <Route path="/tv/genre/:slug" element={<HubPage />} />
            <Route path="/tv/streaming/:slug" element={<HubPage />} />
            <Route path="/hindi-dubbed" element={<HubPage />} />
            <Route path="/tamil-dubbed" element={<HubPage />} />
            <Route path="/telugu-dubbed" element={<HubPage />} />
            <Route path="/malayalam-dubbed" element={<HubPage />} />
            <Route path="/kannada-dubbed" element={<HubPage />} />
            <Route path="/privacy" element={<LegalPage />} />
            <Route path="/terms" element={<LegalPage />} />
            <Route path="/about" element={<LegalPage />} />
            <Route path="/sources" element={<LegalPage />} />
            <Route path="/disclaimer" element={<LegalPage />} />
            <Route path="/corrections" element={<LegalPage />} />
            <Route path="/accessibility" element={<LegalPage />} />
            <Route path="/contact" element={<LegalPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>
      <Footer />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}
