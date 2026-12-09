// The reader's country, guessed from the device's own settings: its time zone first, then the languages
// the browser asks for. Nothing leaves the device (no IP lookup, no location prompt), and a country the
// reader picks in the header always wins.

/** No country detected or chosen: worldwide picks, no country's streaming or ratings bias */
export const GLOBAL = 'GLOBAL'
/** The default before detection existed, so a saved India may not have been a choice */
const OLD_DEFAULT = 'IN'

const ZONES: Record<string, string> = {
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN',
  'Asia/Seoul': 'KR',
  'Asia/Tokyo': 'JP',
  'Europe/London': 'GB', 'Europe/Belfast': 'GB', 'Europe/Guernsey': 'GB', 'Europe/Isle_of_Man': 'GB', 'Europe/Jersey': 'GB',
  'Pacific/Honolulu': 'US',
}

// US zones only: America/* also covers Canada, Mexico and South America
const US_ZONE = /^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Adak|Juneau|Sitka|Nome|Yakutat|Metlakatla|Detroit|Boise|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)$/

const REGION_TAGS = new Set(['IN', 'KR', 'JP', 'GB', 'AU', 'US'])
// A bare language (no country) that points to one market: Korean, Japanese, India's languages
const LANGUAGES: Record<string, string> = {
  ko: 'KR', ja: 'JP', hi: 'IN', ta: 'IN', te: 'IN', ml: 'IN', kn: 'IN', bn: 'IN', mr: 'IN', pa: 'IN', gu: 'IN', or: 'IN', as: 'IN',
}

function fromZone(zone?: string): string | undefined {
  if (!zone) return undefined
  if (ZONES[zone]) return ZONES[zone]
  if (zone.startsWith('Australia/')) return 'AU'
  if (US_ZONE.test(zone)) return 'US'
  return undefined
}

function fromLanguage(tag: string): string | undefined {
  const [lang, region] = tag.split('-')
  if (region) {
    const r = region.toUpperCase()
    return REGION_TAGS.has(r) ? r : undefined
  }
  return LANGUAGES[lang.toLowerCase()]
}

/** The market the device's settings point to, if any */
export function detectMarket(timeZone: string | undefined, languages: readonly string[]): string | undefined {
  const z = fromZone(timeZone)
  if (z) return z
  for (const tag of languages) {
    const m = fromLanguage(tag)
    if (m) return m
  }
  return undefined
}

export interface DeviceSettings { timeZone?: string; languages: readonly string[] }

/**
 * The country to start in. A pick from the header is kept. Saved preferences from before detection existed
 * carry no "picked" mark, so a saved country other than the old default counts as a pick; a saved India
 * was usually just the default and gets detected again.
 */
export function startingMarket(saved: { market?: string; marketPicked?: boolean } | null, device: DeviceSettings): string {
  if (saved?.market && (saved.marketPicked || saved.market !== OLD_DEFAULT)) return saved.market
  return detectMarket(device.timeZone, device.languages) ?? GLOBAL
}

/** What the browser says about itself, read locally */
export function deviceSettings(): DeviceSettings {
  let timeZone: string | undefined
  try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } catch { /* very old browsers */ }
  const languages = typeof navigator === 'undefined' ? [] : (navigator.languages?.length ? navigator.languages : [navigator.language].filter(Boolean))
  return { timeZone, languages }
}
