// ─── Content Types ───────────────────────────────────────────────────────────

export type ContentType =
  | 'movie'
  | 'short_film'
  | 'documentary'
  | 'animation'
  | 'anime_film'
  | 'concert_film'
  | 'tv_movie'
  | 'special'
  | 'anthology'
  | 'tv_series'

export type AvailabilityType =
  | 'streaming'
  | 'subscription'
  | 'free'
  | 'ad_supported'
  | 'rent'
  | 'buy'
  | 'tv'
  | 'broadcast'
  | 'physical'
  | 'other'

export type AvailabilityStatus =
  | 'confirmed'
  | 'recently_verified'
  | 'unverified'
  | 'historical'
  | 'expired'
  | 'coming_soon'
  | 'unavailable'

// ─── Content ─────────────────────────────────────────────────────────────────

export interface LocalizedTitle {
  language: string
  title: string
  script?: string
}

export interface ExternalIdentifier {
  source: 'imdb' | 'tmdb' | 'wikidata' | string
  id: string
  url?: string
}

export interface ContentVersion {
  id: string
  name: string
  type: 'theatrical' | 'extended' | 'directors_cut' | 'remaster' | 'restoration' | 'regional' | 'other'
  runtime?: number
  notes?: string
}

export interface ReleaseDate {
  market: string
  date: string
  type: 'theatrical' | 'streaming' | 'digital' | 'physical' | 'broadcast'
}

export interface Ratings {
  source: string
  value: string | number
  scale?: number
  count?: number
}

export interface Certification {
  market: string
  rating: string
  description?: string
}

export interface ContentSummary {
  id: string
  type: ContentType
  title: string
  originalTitle?: string
  year: number
  runtime?: number
  genres: string[]
  languages: string[]
  countries: string[]
  posterPath?: string
  backdropPath?: string
  overview: string
  rating?: number
  popularity?: number
}

export interface Content extends ContentSummary {
  tagline?: string
  alternativeTitles?: string[]
  localizedTitles?: LocalizedTitle[]
  releaseDates?: ReleaseDate[]
  keywords?: string[]
  productionCompanies?: string[]
  distributors?: string[]
  directors?: string[]
  writers?: string[]
  cast?: CastMember[]
  crew?: CrewMember[]
  /** TMDB collection this film belongs to (only when 2+ parts are in the catalogue) */
  collection?: { id: string; name: string } | null
  /** Where-to-watch offers per market code, compiled from JustWatch */
  availability?: Record<string, Offer[]>
  franchise?: string
  collections?: string[]
  versions?: ContentVersion[]
  trailers?: Trailer[]
  ratings?: Ratings[]
  certifications?: Certification[]
  /** First release, YYYY-MM-DD (TMDB) */
  releaseDate?: string | null
  /** US dollars, as reported to TMDB */
  budget?: number | null
  revenue?: number | null
  homepage?: string | null
  /** Language versions released per country, original first (India only for now): {IN: ['te', 'hi', 'ta']} */
  releaseLanguages?: Record<string, string[]> | null
  externalIds?: ExternalIdentifier[]
  availabilitySummary?: Record<string, AvailabilityEntry[]>
  sources?: DataSource[]
  lastUpdated?: string
}

export interface CastMember {
  personId: string
  name: string
  character?: string | null
  order?: number
  /** TMDB image path, e.g. /abc.jpg; build the URL with tmdbImg() */
  profilePath?: string | null
}

export interface CrewMember {
  personId: string
  name: string
  role: PersonRole['role']
  profilePath?: string | null
}

export type OfferType = 'subscription' | 'free' | 'ad_supported' | 'rent' | 'buy' | 'other'

/** Compact where-to-watch offer: provider, type, link, quality */
export interface Offer {
  /** provider name */
  p: string
  t: OfferType
  /** TMDB provider logo path */
  l?: string
  /** TMDB watch page for this film and country (JustWatch data) */
  u?: string
  q?: string
}

/** A person as compiled into /data/people/{shard}.json */
export interface PersonRecord {
  id: string
  name: string
  photo?: string
  born?: number
  died?: number
  professions?: string[]
  /** [contentId, role, character?] */
  credits: [string, PersonRole['role'], string?][]
}

/** TMDB person details from /data/people-bio/{shard}.json (only for people with 3+ films) */
export interface PersonBio {
  bio?: string
  birthday?: string
  deathday?: string
  birthplace?: string
}

/** A film series from /data/collections/index.json; parts are content ids in release order */
export interface CollectionRecord {
  id: string
  name: string
  parts: string[]
  votes: number
}

// ─── Trailer ─────────────────────────────────────────────────────────────────

export interface Trailer {
  id: string
  contentId: string
  name: string
  type: 'teaser' | 'trailer' | 'final_trailer' | 'international' | 'featurette' | 'clip' | 'other'
  language: string
  site: 'youtube' | 'vimeo' | 'other'
  key: string
  official: boolean
  publishedAt?: string
}

// ─── Person ───────────────────────────────────────────────────────────────────

export interface Person {
  id: string
  name: string
  aliases?: string[]
  biography?: string
  birthday?: string
  birthplace?: string
  profilePath?: string
  knownFor?: string[]
  roles?: PersonRole[]
  externalIds?: ExternalIdentifier[]
  sources?: DataSource[]
  lastUpdated?: string
}

export interface PersonRole {
  contentId: string
  contentTitle: string
  role: 'director' | 'writer' | 'actor' | 'producer' | 'composer' | 'cinematographer' | 'editor' | 'other'
  character?: string
  year?: number
}

// ─── Provider ────────────────────────────────────────────────────────────────

export type ProviderType =
  | 'streaming'
  | 'tv_network'
  | 'digital_store'
  | 'rental'
  | 'broadcaster'
  | 'fast'
  | 'physical'

export interface Provider {
  id: string
  name: string
  type: ProviderType
  logoPath?: string
  website?: string
  officialUrl?: string
  affiliateUrl?: string
  markets?: string[]
  availabilityCategories?: AvailabilityType[]
  description?: string
  sources?: DataSource[]
  lastUpdated?: string
}

// ─── Market ───────────────────────────────────────────────────────────────────

export interface Market {
  id: string
  name: string
  isoCode: string
  region: string
  continent: string
  languages: string[]
  currency?: string
  timezone?: string
  aliases?: string[]
}

// ─── Availability ─────────────────────────────────────────────────────────────

export interface AvailabilityEntry {
  id: string
  contentId: string
  versionId?: string
  market: string
  providerId: string
  providerName: string
  providerLogo?: string
  type: AvailabilityType
  audioLanguages?: string[]
  subtitleLanguages?: string[]
  resolution?: '4k' | 'hd' | 'sd'
  availableFrom?: string
  availableUntil?: string
  officialUrl?: string
  affiliateUrl?: string
  price?: number
  currency?: string
  status: AvailabilityStatus
  lastVerified?: string
  confidence?: 'high' | 'medium' | 'low'
  notes?: string
}

// ─── Search ───────────────────────────────────────────────────────────────────

export interface SearchIndexEntry {
  id: string
  type: 'content' | 'person' | 'provider' | 'franchise'
  title: string
  normalizedTitle: string
  aliases?: string[]
  year?: number
  contentType?: ContentType
  posterPath?: string
  genres?: string[]
  rating?: number
  popularity?: number
  /** primary language code, e.g. 'hi' */
  language?: string
  /** production countries (ISO codes, up to 3), e.g. ['US', 'GB'] */
  countries?: string[]
  /** original title when it differs, e.g. 'Sen to Chihiro no kamikakushi' (set once search/aka.json loads) */
  aka?: string
  /** Other language versions released in India (dubs), e.g. ['hi', 'ta', 'te'] */
  versions?: string[]
  /** Series only: last year aired (undefined while running), season count, limited series */
  endYear?: number
  seasons?: number
  mini?: boolean
}

/** Row of the people search index (most-credited 20,000 people) */
export interface PersonHit {
  id: string
  name: string
  photo?: string
  films: number
  knownFor: string
}

export interface SearchResult {
  item: SearchIndexEntry
  score: number
  type: 'content' | 'person' | 'provider' | 'franchise'
}

// ─── Manifest ────────────────────────────────────────────────────────────────

export interface DataManifest {
  version: string
  schemaVersion: string
  generatedAt: string
  contentCount: number
  peopleCount: number
  providerCount: number
  marketCount: number
  availabilityCount: number
  tmdbEnriched?: number
  withPoster?: number
  withOverview?: number
  datasets: Record<string, DatasetInfo>
  searchIndexes: Record<string, SearchIndexInfo>
  marketPacks: Record<string, MarketPackInfo>
  supportedMarkets: string[]
  supportedLanguages: string[]
  lastContentUpdate: string
  lastAvailabilityUpdate: string | null
}

export interface DatasetInfo {
  path: string
  size?: number
  count?: number
  lastUpdated: string
  checksum?: string
}

export interface SearchIndexInfo {
  path: string
  type: string
  entryCount: number
  lastUpdated: string
}

export interface MarketPackInfo {
  market: string
  path: string
  contentCount: number
  providerCount: number
  lastUpdated: string
}

// ─── Data Source ──────────────────────────────────────────────────────────────

export interface DataSource {
  id: string
  name: string
  url?: string
  license?: string
  retrievedAt?: string
  lastVerified?: string
  confidence?: 'high' | 'medium' | 'low'
  notes?: string
}

// ─── Franchise / Collection ───────────────────────────────────────────────────

export interface Franchise {
  id: string
  name: string
  description?: string
  posterPath?: string
  backdropPath?: string
  parts?: FranchisePart[]
}

export interface FranchisePart {
  contentId: string
  title: string
  year?: number
  order?: number
  type?: 'main' | 'spinoff' | 'prequel' | 'sequel' | 'remake' | 'adaptation'
}

export interface Collection {
  id: string
  name: string
  description?: string
  posterPath?: string
  parts?: string[]
}

// ─── Genre / Language ─────────────────────────────────────────────────────────

export interface Genre {
  id: string
  name: string
  description?: string
  slug: string
}

export interface Language {
  code: string
  name: string
  nativeName?: string
  script?: string
}

// ─── User Preferences ─────────────────────────────────────────────────────────

export interface UserPreferences {
  market: string
  /** Set once the reader chooses a country; until then it is detected from the device */
  marketPicked?: boolean
  language: string
  theme: 'light' | 'dark' | 'system'
  performanceMode: 'auto' | 'lite' | 'full'
  recentSearches: string[]
  recentlyViewed: string[]
  watchlist: string[]
  favorites: string[]
}

// ─── TV series ───────────────────────────────────────────────────────────────

export interface SeriesCredit {
  personId: string
  name: string
  profilePath?: string | null
  /** cast: character name(s); crew: job */
  character?: string | null
  job?: string
  episodes: number
}

export interface EpisodeRef { season: number; episode: number; name?: string; airDate?: string }

export interface SeasonSummary { number: number; name?: string; episodes: number; airDate?: string | null; poster?: string | null }

/** A series as compiled into /data/tv/{shard}.json */
export interface Series {
  id: string
  tmdbId: number
  imdbId: string
  title: string
  originalTitle?: string | null
  mini: boolean
  startYear?: number | null
  endYear?: number | null
  /** TMDB status: Returning Series, Ended, Canceled, In Production */
  status?: string
  kind?: string
  firstAirDate?: string | null
  lastAirDate?: string | null
  overview: string
  tagline?: string | null
  genres: string[]
  keywords: string[]
  networks: { name: string; logo?: string | null }[]
  countries: string[]
  language?: string
  posterPath?: string | null
  backdropPath?: string | null
  rating?: number
  votes?: number
  tmdbRating?: number
  tmdbVotes?: number
  runtime?: number | null
  seasonCount?: number
  episodeCount?: number
  seasons: SeasonSummary[]
  hasEpisodes: boolean
  lastEpisode?: EpisodeRef | null
  nextEpisode?: EpisodeRef | null
  cast: SeriesCredit[]
  crew: SeriesCredit[]
  trailers: string[]
  certification: Record<string, string>
  availability: Record<string, Offer[]>
  /** Language versions released per country, original first (India only): {IN: ['en', 'hi']} */
  releaseLanguages?: Record<string, string[]> | null
  updated?: string
}

/** [number, name, air date, runtime, rating, votes, still path, overview] */
export type EpisodeRow = [number, string, string | null, number | null, number, number, string | null, string]

export interface Season {
  number: number
  name?: string
  airDate?: string | null
  overview?: string | null
  poster?: string | null
  episodes: EpisodeRow[]
}

/** A person's series credits from /data/people-tv/{shard}.json; name and photo cover TV-only people */
export interface PersonSeriesRecord {
  name: string
  photo?: string | null
  /** [tmdb series id, role ('cast', 'creator', 'director', 'writer', 'producer', …), character or job, episodes] */
  credits: [number, string, string | null, number][]
}
