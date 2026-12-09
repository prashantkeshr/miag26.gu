import { ExternalLink } from 'lucide-react'
import type { Offer, OfferType } from '@/types'
import { tmdbImg } from '@/services/catalog'
import { usePreferences } from '@/hooks/usePreferences'
import { GLOBAL } from '@/services/detectRegion'

const JUSTWATCH: Record<string, string> = { IN: 'in', US: 'us', GB: 'uk', JP: 'jp', KR: 'kr', AU: 'au' }
export const MARKET_NAME: Record<string, string> = { IN: 'India', US: 'the US', GB: 'the UK', JP: 'Japan', KR: 'South Korea', AU: 'Australia' }
const OFFER_GROUPS: { type: OfferType; label: string }[] = [
  { type: 'subscription', label: 'Stream' },
  { type: 'free', label: 'Free' },
  { type: 'ad_supported', label: 'Free with ads' },
  { type: 'rent', label: 'Rent' },
  { type: 'buy', label: 'Buy' },
]

function OfferChip({ offer }: { offer: Offer }) {
  const body = (
    <>
      {offer.l ? (
        <img src={tmdbImg(offer.l, 'w92')} alt="" loading="lazy" className="w-8 h-8 rounded-[7px] shrink-0 object-cover transition-transform duration-300 group-hover:scale-110" />
      ) : (
        <span className="w-8 h-8 rounded-[7px] grid place-items-center shrink-0 font-display font-black text-[15px] bg-[var(--seat)] text-[var(--light)]" aria-hidden>
          {offer.p.charAt(0)}
        </span>
      )}
      <span className="font-semibold text-[14.5px] leading-tight">{offer.p}</span>
      {offer.q && offer.q !== 'sd' && <span className="text-[11px] font-bold uppercase text-[var(--dust)] border border-[var(--line)] rounded px-1">{offer.q}</span>}
      {offer.u && <ExternalLink size={14} className="text-[var(--dust)] ml-auto group-hover:text-[var(--tungsten)]" />}
    </>
  )
  const cls = 'group flex items-center gap-3 h-12 pl-2 pr-3.5 rounded-[10px] border border-[var(--line)] bg-[var(--velvet)] transition-all duration-300 hover:border-[var(--tungsten)] hover:-translate-y-0.5'
  return offer.u
    ? <a href={offer.u} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>
    : <span className={cls}>{body}</span>
}

/** Offers in the reader's country, grouped by stream / free / rent / buy, with a JustWatch fallback. */
export function WhereToWatch({ title, availability }: { title: string; availability?: Record<string, Offer[]> }) {
  const { prefs, setPrefs } = usePreferences()
  const jw = `https://www.justwatch.com/${JUSTWATCH[prefs.market] ?? 'us'}/search?q=${encodeURIComponent(title)}`
  const offers = availability?.[prefs.market] ?? []
  const elsewhere = Object.keys(availability ?? {}).filter((m) => m !== prefs.market && availability![m].length)
  const country = MARKET_NAME[prefs.market] ?? prefs.market
  const isGlobal = prefs.market === GLOBAL

  if (!offers.length) {
    return (
      <div className="rounded-[var(--r-panel)] border border-[var(--line)] bg-[var(--screen)] p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="flex-1">
          <p className="font-semibold text-[16px]">
            {isGlobal
              ? (elsewhere.length ? 'Where it streams depends on your country' : 'No streaming, rental or purchase offers found')
              : `No streaming, rental or purchase offers found in ${country}`}
          </p>
          {elsewhere.length > 0 ? (
            <p className="text-[14px] text-[var(--dust)] mt-2 flex flex-wrap items-center gap-2">
              Available in
              {elsewhere.map((m) => (
                <button key={m} className="chip !h-7 !text-[12.5px]" onClick={() => setPrefs({ market: m, marketPicked: true })}>{MARKET_NAME[m] ?? m}</button>
              ))}
            </p>
          ) : (
            <p className="text-[14px] text-[var(--dust)] mt-1">JustWatch may have newer listings, or try another country in the header.</p>
          )}
        </div>
        <a href={jw} target="_blank" rel="noopener noreferrer" className="btn btn-ghost shrink-0">Check on JustWatch <ExternalLink size={16} /></a>
      </div>
    )
  }

  return (
    <div className="rounded-[var(--r-panel)] border border-[var(--line)] bg-[var(--screen)] p-5 sm:p-6">
      <div className="grid gap-6">
        {OFFER_GROUPS.map(({ type, label }) => {
          const group = offers.filter((o) => o.t === type)
          if (!group.length) return null
          return (
            <div key={type}>
              <h3 className="text-[13px] font-semibold text-[var(--dust)] mb-2.5">{label}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {group.map((o) => <OfferChip key={o.p + o.t} offer={o} />)}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-6 text-[12.5px] text-[var(--dust)]">
        Offers in {country}, data by JustWatch via TMDB. Catalogues change, so check the provider before you pay.{' '}
        <a href={jw} target="_blank" rel="noopener noreferrer" className="text-[var(--tungsten)] hover:underline underline-offset-4">See it on JustWatch</a>
      </p>
    </div>
  )
}
