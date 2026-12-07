import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { Logo } from '@/components/layout/Logo'
import { PosterCardSkeleton } from '@/components/content/PosterCard'
import { loadSearchPart, loadMarkets, loadSeriesIndex, loadStreaming } from '@/services/dataLoader'
import { setMarket, setStreamingHere } from '@/services/regional'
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
    loadStreaming(m, 'all').then((p) => setStreamingHere(m, new Set(Object.values(p).flat())))
  }, [prefs.market])

  useEffect(() => {
    // Start on the 8,000 most-voted films, then fold in the other 42,000 in the background
    Promise.all([loadSearchPart('core'), loadMarkets().catch(() => [] as Market[])])
      .then(([core, mks]) => {
        initSearchEngine(core)
        setMarkets(mks)
        loadSearchPart('rest').then(extendSearchEngine).catch((e) => console.error('Failed to load the full catalogue:', e))
          // Series after the films, so they never delay the first page
          .finally(() => loadSeriesIndex().then(addSeries).catch((e) => console.error('Failed to load series:', e)).finally(markCatalogComplete))
      })
      .catch((e) => { console.error('Failed to load the catalogue:', e); initSearchEngine([]); markCatalogComplete(); setFailed(true) })
      .finally(() => setReady(true))
  }, [])

  // Pages that aren't film/series/person/list/policy pages are released by the shell once the index is in
  useReleaseStatic(ready && staticMode() === 'app', failed)

  if (!ready) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-[var(--velvet)]">
        <div className="text-center page-enter">
          <Logo />
          <div className="mt-6 mx-auto w-40 h-[3px] rounded-full bg-[var(--seat)] overflow-hidden">
            <div className="h-full w-1/3 bg-[var(--tungsten)] rounded-full" style={{ animation: 'loader 1.1s var(--ease-io) infinite' }} />
          </div>
          <p className="mt-4 text-[13px] text-[var(--dust)]">Loading films</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] btn btn-primary">Skip to content</a>
      <ScrollToTop />
      <Header markets={markets} />
      <div id="main">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/discover" element={<BrowsePage />} />
            <Route path="/search" element={<BrowsePage />} />
            <Route path="/top" element={<TopPage />} />
            <Route path="/top/tv" element={<TopPage key="tv" kind="tv" />} />
            <Route path="/movie/:id" element={<MoviePage />} />
            <Route path="/tv/:id" element={<SeriesPage />} />
            <Route path="/tv" element={<BrowsePage kind="tv" />} />
            <Route path="/watchlist" element={<WatchlistPage />} />
            <Route path="/person/:id" element={<PersonPage />} />
            <Route path="/collection/:id" element={<CollectionPage />} />
            <Route path="/collections" element={<CollectionsPage />} />
            <Route path="/developers" element={<DevelopersPage />} />
            <Route path="/language/:slug" element={<HubPage />} />
            <Route path="/genre/:slug" element={<HubPage />} />
            <Route path="/genre/:slug/:lang" element={<HubPage />} />
            <Route path="/year/:y" element={<HubPage />} />
            <Route path="/decade/:d" element={<HubPage />} />
            <Route path="/streaming/:slug" element={<HubPage />} />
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
