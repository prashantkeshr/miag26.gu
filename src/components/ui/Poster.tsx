import { useState } from 'react'
import { posterAt, type PosterSize } from '@/services/catalog'

interface PosterProps {
  src?: string
  title: string
  className?: string
  eager?: boolean
  /** TMDB width to load; cards default to w342 (2x for ~170px), thumbnails w154, the movie hero w500 */
  size?: PosterSize
}

/** Poster image that falls back to a typeset title card when the image is missing or fails. */
export function Poster({ src, title, className = '', eager, size = 'w342' }: PosterProps) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)

  if (!src || failed) {
    return (
      <div className={`w-full h-full grid place-items-center p-3 text-center bg-[var(--seat)] ${className}`}>
        <span className="font-display font-extrabold text-[var(--dim)] leading-none text-[clamp(1rem,2.2vw,1.5rem)] line-clamp-3">
          {title}
        </span>
      </div>
    )
  }

  return (
    <img
      src={posterAt(src, size)}
      alt={`${title} poster`}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  )
}
