import { useEffect, useSyncExternalStore } from 'react'
import type { UserPreferences } from '@/types'
import { GLOBAL, deviceSettings, startingMarket } from '@/services/detectRegion'

const KEY = 'movi_prefs'

const DEFAULTS: UserPreferences = {
  market: GLOBAL,
  language: 'en',
  theme: 'dark',
  performanceMode: 'auto',
  recentSearches: [],
  recentlyViewed: [],
  watchlist: [],
  favorites: [],
}

function load(): UserPreferences {
  let saved: Partial<UserPreferences> | null = null
  try {
    const raw = localStorage.getItem(KEY)
    saved = raw ? (JSON.parse(raw) as Partial<UserPreferences>) : null
  } catch { /* storage blocked or corrupt: start fresh */ }
  // The country comes from the reader's own pick, else from the device's time zone and languages
  return { ...DEFAULTS, ...saved, market: startingMarket(saved, deviceSettings()) }
}

let state = load()
const listeners = new Set<() => void>()

function setPrefs(update: Partial<UserPreferences> | ((prev: UserPreferences) => Partial<UserPreferences>)) {
  const patch = typeof update === 'function' ? update(state) : update
  state = { ...state, ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage full or blocked */ }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

const toggleIn = (list: string[], id: string) =>
  list.includes(id) ? list.filter((i) => i !== id) : [id, ...list]

const actions = {
  setPrefs,
  addRecentSearch: (q: string) => {
    if (!q.trim()) return
    setPrefs((p) => ({ recentSearches: [q, ...p.recentSearches.filter((s) => s !== q)].slice(0, 10) }))
  },
  addRecentlyViewed: (id: string) =>
    setPrefs((p) => ({ recentlyViewed: [id, ...p.recentlyViewed.filter((i) => i !== id)].slice(0, 20) })),
  toggleWatchlist: (id: string) => setPrefs((p) => ({ watchlist: toggleIn(p.watchlist, id) })),
  toggleFavorite: (id: string) => setPrefs((p) => ({ favorites: toggleIn(p.favorites, id) })),
}

export function usePreferences() {
  const prefs = useSyncExternalStore(subscribe, () => state)
  return { prefs, ...actions }
}

export function useThemeSync() {
  const { prefs } = usePreferences()
  useEffect(() => {
    const resolve = () =>
      prefs.theme === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : prefs.theme
    document.documentElement.setAttribute('data-theme', resolve())
  }, [prefs.theme])
}
