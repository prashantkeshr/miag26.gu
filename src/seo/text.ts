// Pure text helpers shared by the app and the Node prerender (no DOM, no app state).

/** Escape text for HTML element content and attribute values */
export const esc = (s: string) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Shorten to at most n characters, cutting on a word and ending with … */
export function clip(s: string, n = 155): string {
  const t = s.replace(/\s+/g, ' ').trim()
  if (t.length <= n) return t
  return t.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[\s,.;:–-]+$/, '') + '…'
}

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', ml: 'Malayalam', kn: 'Kannada', bn: 'Bengali', mr: 'Marathi',
  ja: 'Japanese', ko: 'Korean', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese', ru: 'Russian',
  zh: 'Chinese', sv: 'Swedish', da: 'Danish', fa: 'Persian', tr: 'Turkish', nl: 'Dutch', pl: 'Polish', ar: 'Arabic',
  no: 'Norwegian', fi: 'Finnish', cs: 'Czech', hu: 'Hungarian', th: 'Thai', id: 'Indonesian', ur: 'Urdu', pa: 'Punjabi',
  gu: 'Gujarati', el: 'Greek', he: 'Hebrew', ro: 'Romanian', tl: 'Tagalog', uk: 'Ukrainian', vi: 'Vietnamese',
  yue: 'Cantonese',
}
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' })
export const languageName = (code: string) => {
  if (LANGUAGE_NAMES[code]) return LANGUAGE_NAMES[code]
  try { return languageNames.of(code) ?? code.toUpperCase() } catch { return code.toUpperCase() }
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
const COUNTRY_SHORT: Record<string, string> = { US: 'USA', GB: 'UK' }
/** 'KR' → 'South Korea', 'US' → 'USA' */
export function countryName(code: string) {
  if (COUNTRY_SHORT[code]) return COUNTRY_SHORT[code]
  try { return regionNames.of(code) ?? code } catch { return code }
}

export const GENRE_ORDER = [
  'Action', 'Adventure', 'Animation', 'Biography', 'Comedy', 'Crime', 'Documentary', 'Drama',
  'Family', 'Fantasy', 'Film-Noir', 'History', 'Horror', 'Music', 'Musical', 'Mystery',
  'Romance', 'Sci-Fi', 'Sport', 'Thriller', 'War', 'Western',
]
export const GENRE_LABEL: Record<string, string> = { 'Sci-Fi': 'Science fiction', 'Film-Noir': 'Film noir' }
export const genreLabel = (g: string) => GENRE_LABEL[g] ?? g

/** $839 million, $1.02 billion, $850,000 */
export function formatMoney(usd?: number | null) {
  if (!usd) return ''
  if (usd >= 1e9) return `$${Number((usd / 1e9).toFixed(2))} billion`
  if (usd >= 1e6) return `$${Number((usd / 1e6).toFixed(usd >= 1e8 ? 0 : 1))} million`
  return `$${Math.round(usd).toLocaleString('en-US')}`
}

export function formatVotes(n?: number) {
  if (!n) return ''
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

/** 187 → 'PT3H7M' (schema.org duration) */
export function isoDuration(min?: number): string | undefined {
  if (!min || min <= 0) return undefined
  const h = Math.floor(min / 60)
  const m = min % 60
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}`
}

/** 'Disney+ Hotstar' → 'disney-plus-hotstar' */
export function slugify(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\+/g, ' plus ').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}
