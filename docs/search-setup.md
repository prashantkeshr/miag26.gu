# Getting MOVI.GURU found: the owner's checklist

The site now does everything it can on its own: about 17,700 prerendered pages with answer-first text, structured
data, ranked lists, a sitemap index, `robots.txt` that welcomes search and AI crawlers, `llms.txt`, IndexNow pings
after every deploy, and policy pages. What's left needs you, because it means signing in to accounts that prove you
own the domain. Do these once, in this order.

## 1. Google Search Console (most important; 20 minutes)

1. Go to https://search.google.com/search-console and sign in with the Google account you want to own the site.
2. **Add property → Domain** → type `movi.guru`. Google shows a TXT record like `google-site-verification=…`.
3. At your domain registrar's DNS settings for movi.guru, add that **TXT** record on the root (`@`). Keep the existing
   GitHub Pages records. Back in Search Console press **Verify** (DNS can take a few minutes to an hour).
4. **Sitemaps** (left menu) → enter `https://movi.guru/sitemap.xml` → Submit. It's an index; Google will find the
   film, series, people, list and policy sitemaps inside it.
5. **URL inspection** (top search bar) → paste `https://movi.guru/movie/MOV-00726588` → **Request indexing**. Do the
   same for `https://movi.guru/language/telugu` and `https://movi.guru/hindi-dubbed`. (About 10 a day is allowed;
   don't do all pages: the sitemap covers them.)
6. Check back after a week: **Pages** shows how many are indexed and why others aren't; **Performance** shows the
   searches you appear for. "Crawled – currently not indexed" for long-tail titles is normal at first.

## 2. Bing Webmaster Tools (also feeds ChatGPT search, Copilot and DuckDuckGo; 5 minutes)

1. Go to https://www.bing.com/webmasters and sign in.
2. Choose **Import from Google Search Console** (after step 1 is verified). It copies the site and sitemap.
3. Under **IndexNow**, after the next deploy you should see URLs submitted by the site itself
   (key file `https://movi.guru/96a9c0b627666d2b62b74b72374dda3b.txt`).

## 3. Optional: other engines

- Yandex Webmaster (https://webmaster.yandex.com) and Naver Search Advisor receive IndexNow pings already; adding
  the site there only gives you reports.
- Apple, Perplexity, Claude and OpenAI have no submission form: they crawl, and `robots.txt` allows them.

## 4. Corporate networks (so office firewalls don't block the site)

New domains are often "Uncategorized" and blocked by company web filters. Ask each vendor to categorise
`movi.guru` as **Entertainment** (or "Movies / Streaming Media"). Each takes a minute and no account:

| Filter | Where to ask |
| --- | --- |
| Zscaler | https://sitereview.zscaler.com |
| Fortinet FortiGuard | https://www.fortiguard.com/webfilter |
| Palo Alto Networks | https://urlfiltering.paloaltonetworks.com |
| Cisco Talos | https://talosintelligence.com/reputation_center |
| Broadcom (Symantec) WebPulse | https://sitereview.bluecoat.com |
| Forcepoint | https://csi.forcepoint.com |
| Trellix (McAfee) | https://sitelookup.mcafee.com |
| Check Point | https://www.checkpoint.com/urlcat |

The site itself is already corporate-friendly: no trackers, no ads, no cookies, no third-party scripts, fonts served
from movi.guru, a Content Security Policy, and trailers through YouTube's privacy-enhanced player only when clicked.

## 5. Links from other sites (what moves rankings most after indexing)

- Link to movi.guru from the other Dhurta.org sites (footer or "Our projects").
- Share ranked lists where they answer a question: "Best Telugu movies", "Best Hindi dubbed movies", "Best movies on
  Netflix India" in film communities, Reddit threads, Quora answers. Lists earn links; single film pages rarely do.
- The open JSON dataset (`/developers`) is linkable from GitHub READMEs, Kaggle, data directories.

## What to expect

- Indexing starts within days of step 1; full coverage takes weeks.
- Long-tail searches ("RRR budget and box office collection", "is Kantara available in Hindi") come first; big
  head terms ("best movies") take months and links. No site can be promised the top result for every search.
- The sitemap is rebuilt on every deploy, and the daily deploy pings IndexNow only when the data changed.
