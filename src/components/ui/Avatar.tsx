import { useState } from 'react'
import { initials, tmdbImg } from '@/services/catalog'

/** Round person photo from TMDB, falling back to initials. Sized by the caller via className. */
export function Avatar({ name, path, size = 'w185', className = '' }: {
  name: string
  path?: string | null
  size?: 'w92' | 'w185' | 'h632'
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = !failed ? tmdbImg(path, size) : undefined
  return (
    <span className={`avatar rounded-full overflow-hidden grid place-items-center shrink-0 font-display font-extrabold bg-[var(--seat)] text-[var(--dust)] ${className}`}>
      {src
        ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover object-top" />
        : <span aria-hidden>{initials(name)}</span>}
    </span>
  )
}
