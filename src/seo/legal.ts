// Governance pages: one source for the app's Legal page and the static prerender.
// Owner's decisions (2026-12-07): operator Dhurta.org, Indian law, contact@dhurta.org, non-commercial,
// Grievance Officer named by role, takedown acknowledged in 24 hours and resolved in 15 days.

export interface LegalSection { heading: string; paragraphs: string[]; list?: string[] }
export interface LegalPage { path: string; title: string; description: string; updated: string; sections: LegalSection[] }

export const CONTACT = 'contact@dhurta.org'
const UPDATED = '2026-12-07'

export const LEGAL_PAGES: LegalPage[] = [
  {
    path: '/privacy', title: 'Privacy policy', updated: UPDATED,
    description: 'MOVI.GURU has no accounts, no cookies, no analytics and no ads. What stays on your device, which services load, and your rights.',
    sections: [
      { heading: 'The short version', paragraphs: [
        'MOVI.GURU is run by Dhurta.org. You can use every part of it without an account. We do not use cookies, analytics, advertising, tracking pixels or fingerprinting, and we do not collect, sell or share personal data.',
      ] },
      { heading: 'What stays on your device', paragraphs: [
        'Your choices are saved in your browser\'s local storage under one key, movi_prefs, so they are there next time you visit. It holds your country, theme, watchlist, favourites, recent searches and recently viewed titles. It never leaves your device and we cannot see it. Clearing your browser\'s site data removes it.',
      ] },
      { heading: 'Services your browser contacts', paragraphs: [
        'Loading a page contacts these services. Each receives your IP address and browser details, as any website does:',
      ], list: [
        'GitHub Pages (GitHub, Inc.), which hosts the site and keeps server logs under GitHub\'s privacy statement.',
        'image.tmdb.org, which serves posters and photos.',
        'www.youtube-nocookie.com and i.ytimg.com, only after you press play on a trailer. YouTube\'s privacy-enhanced mode does not set cookies before playback.',
      ] },
      { heading: 'Links to streaming services', paragraphs: [
        'Where-to-watch links are plain links to the services. When you follow one, that service\'s own privacy policy applies. We do not earn money from these links.',
      ] },
      { heading: 'Your rights', paragraphs: [
        'Because we hold no personal data about you, there is nothing for us to access, correct or delete. Your rights under India\'s Digital Personal Data Protection Act, 2023 (DPDP Act) and, where it applies, the EU and UK GDPR still stand; write to us if you have a question about them.',
      ] },
      { heading: 'Children', paragraphs: ['MOVI.GURU is a general-audience information site. It does not knowingly collect data from anyone, including children.'] },
      { heading: 'Changes and contact', paragraphs: [
        `If this policy changes, the date at the top changes and the previous version stays in the site's public history. Questions or complaints: ${CONTACT} (Grievance Officer, Dhurta.org).`,
      ] },
    ],
  },
  {
    path: '/terms', title: 'Terms of use', updated: '2026-12-22',
    description: 'The terms for using MOVI.GURU: a free, non-commercial film information service run by Dhurta.org under Indian law.',
    sections: [
      { heading: 'The service', paragraphs: [
        'MOVI.GURU is a free, non-commercial information service about films and TV series, run by Dhurta.org. By using it you agree to these terms.',
      ] },
      { heading: 'Accuracy', paragraphs: [
        'Ratings, credits, release details, box office figures and where-to-watch information come from third-party sources (see Sources). We work to keep them right, but we give no warranty that they are complete, accurate or current. Check with the streaming service before you subscribe or rent.',
      ] },
      { heading: 'Acceptable use', paragraphs: [
        'Use the site for personal, non-commercial purposes. Do not overload it, attack it, or scrape it in a way that harms other visitors. The JSON files at data.movi.guru are published for developers, for non-commercial use with credit. The API page explains how to use them, and the licences on the Sources page apply.',
      ] },
      { heading: 'Content and trademarks', paragraphs: [
        'Film titles, posters, images and logos belong to their owners and are shown to identify the work. MOVI.GURU does not host or stream any film or series.',
      ] },
      { heading: 'Liability', paragraphs: [
        'The service is provided as it is. To the extent the law allows, Dhurta.org is not liable for losses arising from its use.',
      ] },
      { heading: 'Law', paragraphs: [
        `These terms are governed by the laws of India. Questions: ${CONTACT}.`,
      ] },
    ],
  },
  {
    path: '/about', title: 'About MOVI.GURU', updated: UPDATED,
    description: 'Who runs MOVI.GURU, how its rankings work, where the language and streaming data comes from, and why there is no paid placement.',
    sections: [
      { heading: 'Who we are', paragraphs: [
        'MOVI.GURU is a project of Dhurta.org: ratings, rankings and where to watch for 50,000 films and 10,000 TV series, free and without ads.',
      ] },
      { heading: 'How rankings work', paragraphs: [
        'Top lists use a weighted rating, the method IMDb uses for its Top 250: a title\'s IMDb rating is pulled toward the average until it has enough votes, so a film needs both a high score and many voters to rank high.',
        'Lists marked "Popular in your country" also lift titles made in your country or in its languages, and titles you can stream there.',
      ] },
      { heading: 'Language versions', paragraphs: [
        'The "Released in India in" line comes from IMDb\'s regional release titles. We count a language only when there is clear evidence of a release in it: a title written in that language\'s script, a dubbed-version note, or a real release type. Some genuine dubs are missing as a result; we prefer that to listing versions that do not exist.',
      ] },
      { heading: 'Independence', paragraphs: [
        'No studio, distributor or streaming service pays for placement, and we earn nothing from where-to-watch links.',
      ] },
      { heading: 'Freshness', paragraphs: [
        'Ratings and credits are rebuilt from the IMDb datasets; streaming availability is refreshed monthly. Each film page states its sources.',
      ] },
    ],
  },
  {
    path: '/sources', title: 'Sources and attribution', updated: '2026-12-22',
    description: 'Where MOVI.GURU\'s data comes from: IMDb datasets, TMDB, JustWatch via TMDB and Wikidata, and the terms each one sets.',
    sections: [
      { heading: 'IMDb', paragraphs: [
        'Ratings, vote counts, titles, credits and regional release titles come from the IMDb non-commercial datasets, used under IMDb\'s terms for personal and non-commercial use. MOVI.GURU is not affiliated with IMDb.',
      ] },
      { heading: 'TMDB', paragraphs: [
        'Posters, photos, plot summaries, trailers, release dates, certificates, budgets and box office figures come from The Movie Database (TMDB). This product uses the TMDB API but is not endorsed or certified by TMDB.',
      ] },
      { heading: 'JustWatch', paragraphs: ['Where-to-watch information is provided by JustWatch through the TMDB API.'] },
      { heading: 'Wikidata', paragraphs: ['Countries and original languages come in part from Wikidata, available under CC0.'] },
      { heading: 'Using our data', paragraphs: [
        'The JSON files at data.movi.guru inherit these sources\' terms: non-commercial use only. Commercial use needs your own agreements with IMDb and TMDB.',
      ] },
    ],
  },
  {
    path: '/disclaimer', title: 'Disclaimer', updated: UPDATED,
    description: 'MOVI.GURU does not host or stream films. Where-to-watch links go to official services. Not affiliated with any studio or service.',
    sections: [
      { heading: 'We do not host or stream films', paragraphs: [
        'MOVI.GURU is an information site. It does not host, stream or link to unauthorised copies of any film or series. Where-to-watch links point only to official streaming, rental and purchase services.',
      ] },
      { heading: 'No affiliation', paragraphs: [
        'MOVI.GURU is not affiliated with, sponsored by or endorsed by any studio, distributor, streaming service, IMDb or TMDB. Names and logos belong to their owners.',
      ] },
      { heading: 'Availability changes', paragraphs: [
        'Streaming catalogues change often and vary by country. Confirm on the service before you pay.',
      ] },
    ],
  },
  {
    path: '/corrections', title: 'Corrections and takedown', updated: UPDATED,
    description: 'Report wrong information or ask for content to be removed. Grievance Officer, Dhurta.org: acknowledged in 24 hours, resolved in 15 days.',
    sections: [
      { heading: 'Report a mistake', paragraphs: [
        `Write to ${CONTACT} with the page address, what is wrong, and a source for the correct information. Data we take from IMDb or TMDB is best corrected there too, so the fix reaches every site that uses it.`,
      ] },
      { heading: 'Ask for removal', paragraphs: [
        'If you believe something on MOVI.GURU infringes your rights or breaks the law, send the page address, what you want removed, and why, with your name and contact details. Rights holders should show they own or represent the work.',
      ] },
      { heading: 'Grievance Officer', paragraphs: [
        `Grievance Officer, Dhurta.org, ${CONTACT}. Under India's Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, we acknowledge complaints within 24 hours and resolve them within 15 days.`,
      ] },
    ],
  },
  {
    path: '/accessibility', title: 'Accessibility', updated: UPDATED,
    description: 'MOVI.GURU aims to meet WCAG 2.2 AA: keyboard use, screen readers, contrast and reduced motion. Known gaps and how to report a barrier.',
    sections: [
      { heading: 'Our target', paragraphs: [
        'We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.',
      ] },
      { heading: 'What works today', paragraphs: ['The site is built to be usable with:'], list: [
        'A keyboard alone, with a visible focus outline and a "Skip to content" link.',
        'Screen readers: pages use headings, landmarks and text alternatives for posters and photos.',
        'Light and dark themes with readable contrast.',
        'Reduced motion: animations calm down when your system asks for less motion.',
      ] },
      { heading: 'Known gaps', paragraphs: [
        'Trailer videos come from YouTube and use its player\'s captions. Some posters from older films lack a description beyond the title.',
      ] },
      { heading: 'Report a barrier', paragraphs: [`Tell us what you were trying to do and where it failed: ${CONTACT}.`] },
    ],
  },
  {
    path: '/contact', title: 'Contact', updated: UPDATED,
    description: 'Contact MOVI.GURU and Dhurta.org about data corrections, removal requests, privacy, accessibility or security.',
    sections: [
      { heading: 'Write to us', paragraphs: [
        `Email ${CONTACT}. We read every message. Please include the page address and, for corrections, a source.`,
      ] },
      { heading: 'Which page helps', paragraphs: ['Some questions have their own page:'], list: [
        'Wrong information or removal requests: Corrections and takedown.',
        'Personal data: Privacy policy.',
        'Barriers to using the site: Accessibility.',
        'Security issues: see /.well-known/security.txt.',
      ] },
    ],
  },
]

export const legalPage = (path: string) => LEGAL_PAGES.find((p) => p.path === path)
