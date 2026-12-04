import { useState } from 'react'

interface PosterProps {
  src?: string
  title: string
  className?: string
  eager?: boolean
}

/** Poster image that falls back to a typeset title card when the image is missing or fails. */
export function Poster({ src, title, className = '', eager }: PosterProps) {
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
      src={src}
      alt={`${title} poster`}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className} transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  )
}
