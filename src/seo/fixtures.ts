// Test data shared by the src/seo and scripts/seo tests (type-only imports; nothing here runs in the app).
import type { Content, PersonRecord, SearchIndexEntry, Series } from '../types/index.ts'

export const rrr = {
  id: 'MOV-00726588', type: 'movie', title: 'RRR', originalTitle: 'RRR (Rise Roar Revolt)', year: 2022, runtime: 187,
  genres: ['Action', 'Drama'], languages: ['te', 'en', 'hi'], countries: ['IN'],
  posterPath: 'https://image.tmdb.org/t/p/w500/wE0I6efAW4cDDmZQWtwZMOW44EJ.jpg',
  overview: "A fictional history of two legendary revolutionaries' journey away from home before they began fighting for their country in the 1920s.",
  rating: 7.8, popularity: 227631,
  alternativeTitles: ['RRR (Rise Roar Revolt)', 'Rise Roar Revolt'],
  productionCompanies: ['DVV Entertainment'],
  releaseDate: '2022-03-24',
  releaseDates: [{ market: 'IN', date: '2022-03-25', type: 'theatrical' }, { market: 'US', date: '2022-03-30', type: 'theatrical' }],
  certifications: [{ market: 'IN', rating: 'UA' }, { market: 'US', rating: 'NR' }, { market: 'GB', rating: '15' }],
  budget: 69_000_000, revenue: 166_602_994,
  releaseLanguages: { IN: ['te', 'ta', 'kn', 'ml', 'hi'] },
  directors: ['S.S. Rajamouli'],
  writers: ['Vijayendra Prasad', 'S.S. Rajamouli'],
  cast: [
    { personId: 'nm1694524', name: 'N.T. Rama Rao Jr.', character: 'Komaram Bheem', order: 1 },
    { personId: 'nm2776304', name: 'Ram Charan', character: 'Alluri Sitarama Raju', order: 2 },
    { personId: 'nm1102278', name: 'Ajay Devgn', character: 'Venkata Rama Raju', order: 3 },
    { personId: 'nm0829032', name: 'Ray Stevenson', character: 'Scott Buxton', order: 4 },
  ],
  crew: [{ personId: 'nm1442514', name: 'S.S. Rajamouli', role: 'director' }],
  availability: {
    IN: [{ p: 'Netflix', t: 'subscription' }, { p: 'Zee5', t: 'subscription' }, { p: 'Apple TV', t: 'rent' }],
    US: [{ p: 'Netflix', t: 'subscription' }],
  },
  trailers: [{ id: 't1', contentId: 'MOV-00726588', name: 'Trailer', type: 'trailer', language: 'en', site: 'youtube', key: 'NgBoMJy386M' }],
  externalIds: [{ source: 'imdb', id: 'tt8178634' }, { source: 'tmdb', id: '579974' }, { source: 'wikidata', id: 'Q60424165' }],
} as unknown as Content

/** Only what every record has */
export const bare = { id: 'MOV-00000001', type: 'movie', title: 'Untitled', year: 1999, genres: [], languages: [], countries: [], overview: '' } as unknown as Content

export const breakingBad = {
  id: 'TV-1396', tmdbId: 1396, imdbId: 'tt0903747', title: 'Breaking Bad', originalTitle: 'Breaking Bad', mini: false,
  startYear: 2008, endYear: 2013, status: 'Ended', firstAirDate: '2008-01-20', lastAirDate: '2013-09-29',
  overview: 'Walter White, a New Mexico chemistry teacher, is diagnosed with Stage III cancer.',
  genres: ['Crime', 'Drama', 'Thriller'], keywords: [], networks: [{ name: 'AMC' }], countries: ['US'], language: 'en',
  posterPath: 'https://image.tmdb.org/t/p/w500/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg', rating: 9.5, votes: 2_700_000,
  seasonCount: 5, episodeCount: 62, seasons: [], hasEpisodes: true,
  cast: [{ personId: 'nm0186505', name: 'Bryan Cranston', character: 'Walter White', episodes: 62 },
    { personId: 'nm0666739', name: 'Aaron Paul', character: 'Jesse Pinkman', episodes: 62 }],
  crew: [{ personId: 'nm0319213', name: 'Vince Gilligan', job: 'Creator', episodes: 62 }],
  trailers: ['HhesaQXLuRY'], certification: { IN: 'A', US: 'TV-MA' },
  availability: { IN: [{ p: 'Netflix', t: 'subscription' }] },
  releaseLanguages: { IN: ['en', 'hi'] },
} as unknown as Series

export const person = {
  id: 'nm1442514', name: 'S.S. Rajamouli', born: 1973, photo: '/qPskSZxvoYflC8Bye4tGNBSroy5.jpg',
  professions: ['director', 'writer'], credits: [['MOV-00726588', 'director']],
} as unknown as PersonRecord

export const entry = (id: string, over: Partial<SearchIndexEntry> = {}): SearchIndexEntry =>
  ({ id, title: id, year: 2020, genres: ['Action'], rating: 7, popularity: 1000, language: 'te', posterPath: `https://image.tmdb.org/t/p/w500/${id}.jpg`, contentType: 'movie', ...over }) as unknown as SearchIndexEntry
