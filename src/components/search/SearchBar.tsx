import { useState, useRef, useEffect, useId } from 'react'
import { Search, X, Clock } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { PersonHit, SearchIndexEntry } from '@/types'
import { ensureAka, getSuggestions } from '@/services/searchEngine'
import { fold, prefixMatch } from '@/services/wordMatch'
import { ensurePeople, searchPeople } from '@/services/peopleSearch'
import { Avatar } from '@/components/ui/Avatar'
import { usePreferences } from '@/hooks/usePreferences'
import { Poster } from '@/components/ui/Poster'
import { isSeries, titleHref, yearSpan } from '@/services/catalog'

interface SearchBarProps {
  size?: 'compact' | 'large'
  placeholder?: string
  autoFocus?: boolean
  initialValue?: string
  hotkey?: boolean
  onSearch?: (query: string) => void
}

export function SearchBar({
  size = 'compact',
  placeholder = 'Search films, series and people',
  autoFocus,
  initialValue = '',
  hotkey,
  onSearch,
}: SearchBarProps) {
  const [query, setQuery] = useState(initialValue)
  const [suggestions, setSuggestions] = useState<SearchIndexEntry[]>([])
  const [people, setPeople] = useState<PersonHit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { prefs, addRecentSearch } = usePreferences()
  const listId = useId()

  useEffect(() => { setQuery(initialValue) }, [initialValue])

  useEffect(() => {
    if (!hotkey) return
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, [contenteditable]')
      if (e.key === '/' && !typing) { e.preventDefault(); inputRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hotkey])

  const recents = query.length < 2 ? prefs.recentSearches.slice(0, 5) : []
  const showPanel = open && (suggestions.length > 0 || people.length > 0 || recents.length > 0)
  // One list for keyboard navigation: people first, then films
  const options = [...people.map((p) => ({ kind: 'person' as const, p })), ...suggestions.map((f) => ({ kind: 'film' as const, f }))]

  const change = (v: string) => {
    setQuery(v)
    setActive(-1)
    const long = v.trim().length >= 2
    setSuggestions(long ? getSuggestions(v).slice(0, 5) : [])
    // Names need 3 letters: two ("up") match too many obscure people
    setPeople(v.trim().length >= 3 ? searchPeople(v, 3) : [])
  }

  // The people index arrives after the first focus; refresh the panel when it does
  const focus = () => {
    setOpen(true)
    ensurePeople().then(() => { if ((inputRef.current?.value.trim().length ?? 0) >= 3) setPeople(searchPeople(inputRef.current!.value, 3)) })
    ensureAka().then(() => { const v = inputRef.current?.value ?? ''; if (v.trim().length >= 2) setSuggestions(getSuggestions(v).slice(0, 5)) })
  }

  const close = () => { setOpen(false); setSuggestions([]); setPeople([]); inputRef.current?.blur() }

  const submit = (q: string) => {
    const t = q.trim()
    if (!t) return
    addRecentSearch(t)
    close()
    if (onSearch) onSearch(t)
    else navigate(`/search?q=${encodeURIComponent(t)}`)
  }

  // Matched on the original title, not the English one: show it, so the suggestion makes sense
  const terms = fold(query).split(' ')
  const viaAka = (item: SearchIndexEntry) =>
    item.aka && !prefixMatch(terms, fold(item.title).split(' ')) ? item.aka : null

  const openItem = (item: SearchIndexEntry) => {
    addRecentSearch(item.title)
    close()
    setQuery('')
    navigate(titleHref(item))
  }

  const openPerson = (p: PersonHit) => {
    addRecentSearch(p.name)
    close()
    setQuery('')
    navigate(`/person/${p.id}`)
  }

  const openOption = (o: (typeof options)[number]) => (o.kind === 'person' ? openPerson(o.p) : openItem(o.f))

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, -1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (active >= 0 && options[active]) openOption(options[active])
      else submit(query)
    } else if (e.key === 'Escape') close()
  }

  const large = size === 'large'

  return (
    <div className="relative w-full">
      <div
        className={`group flex items-center gap-3 rounded-full border transition-[border-color,background,box-shadow] duration-200
          ${large ? 'h-14 px-5' : 'h-10 px-4'}
          ${open ? 'bg-[var(--screen)] border-[var(--tungsten)] shadow-[0_0_0_4px_var(--tungsten-wash)]' : 'bg-[var(--seat)] border-transparent hover:border-[var(--line)]'}`}
      >
        <Search size={large ? 20 : 17} className="shrink-0 text-[var(--dust)]" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => change(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={focus}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={`flex-1 min-w-0 bg-transparent outline-none placeholder:text-[var(--dim)] ${large ? 'text-[17px]' : 'text-[14px]'} [&::-webkit-search-cancel-button]:hidden`}
          role="combobox"
          aria-label="Search films, series and people"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        />
        {query ? (
          <button onClick={() => { change(''); inputRef.current?.focus() }} className="p-1 rounded-full text-[var(--dust)] hover:text-[var(--light)]" aria-label="Clear search">
            <X size={16} />
          </button>
        ) : hotkey ? (
          <kbd className="hidden md:grid place-items-center w-6 h-6 rounded-md border border-[var(--line)] text-[12px] text-[var(--dust)]" aria-hidden>/</kbd>
        ) : null}
      </div>

      {showPanel && (
        <div
          id={listId}
          role="listbox"
          className="pop-enter absolute top-full left-0 right-0 mt-2 z-50 overflow-hidden rounded-[var(--r-panel)] border border-[var(--line)] bg-[var(--screen)] shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
        >
          {recents.length > 0 && (
            <div className="py-2">
              <p className="px-4 py-1.5 text-[12px] font-semibold text-[var(--dust)]">Recent searches</p>
              {recents.map((s) => (
                <button key={s} onMouseDown={(e) => e.preventDefault()} onClick={() => submit(s)} className="w-full flex items-center gap-3 px-4 py-2 text-left text-[14px] hover:bg-[var(--seat)]">
                  <Clock size={15} className="text-[var(--dim)]" /> {s}
                </button>
              ))}
            </div>
          )}
          {people.length > 0 && (
            <div className="pt-2 pb-1">
              <p className="px-4 py-1 text-[12px] font-semibold text-[var(--dust)]">People</p>
              {people.map((p, i) => (
                <button
                  key={p.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => openPerson(p)}
                  className={`w-full flex items-center gap-3.5 px-3 py-2 text-left transition-colors ${i === active ? 'bg-[var(--seat)]' : ''}`}
                >
                  <Avatar name={p.name} path={p.photo} size="w92" className="w-9 h-9 text-[13px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold truncate">{p.name}</span>
                    <span className="block text-[12.5px] text-[var(--dust)] truncate">{p.knownFor ? `${p.knownFor}, ` : ''}{p.films} films</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {suggestions.length > 0 && (
            <div className="py-1.5">
              {people.length > 0 && <p className="px-4 py-1 text-[12px] font-semibold text-[var(--dust)]">Titles</p>}
              {suggestions.map((item, j) => { const i = j + people.length; return (
                <button
                  key={item.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => openItem(item)}
                  className={`w-full flex items-center gap-3.5 px-3 py-2 text-left transition-colors ${i === active ? 'bg-[var(--seat)]' : ''}`}
                >
                  <span className="w-9 aspect-[2/3] rounded-[4px] overflow-hidden shrink-0 bg-[var(--seat)]">
                    <Poster src={item.posterPath} title={item.title} size="w92" className="w-full h-full object-cover" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold truncate">{item.title}</span>
                    {viaAka(item) && <span className="block text-[12.5px] text-[var(--dust)] italic truncate">{viaAka(item)}</span>}
                    <span className="flex gap-3 text-[12.5px] text-[var(--dust)]">
                      {item.year ? <span className="tabular">{isSeries(item) ? yearSpan(item) : item.year}</span> : null}
                      {isSeries(item) && <span>{item.mini ? 'Limited series' : 'Series'}</span>}
                      {item.rating ? <span className="text-[var(--tungsten)]">★ {item.rating.toFixed(1)}</span> : null}
                    </span>
                  </span>
                </button>
              )})}
            </div>
          )}
          {(suggestions.length > 0 || people.length > 0) && (
            <div>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => submit(query)}
                className="w-full flex items-center gap-3 px-4 py-3 mt-1 border-t border-[var(--line-lo)] text-left text-[14px] font-semibold text-[var(--tungsten)] hover:bg-[var(--seat)]"
              >
                <Search size={15} /> See all results for “{query.trim()}”
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
