import { Star } from 'lucide-react'
import { formatVotes } from '@/services/catalog'

interface RatingProps {
  value?: number
  votes?: number
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function Rating({ value, votes, size = 'sm', className = '' }: RatingProps) {
  if (!value) return null
  const s = { sm: [13, 'text-[13px]'], md: [16, 'text-[15px]'], lg: [24, 'text-2xl'] }[size] as [number, string]
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} aria-label={`Rated ${value} out of 10`}>
      <Star size={s[0]} className="fill-[var(--tungsten)] text-[var(--tungsten)] shrink-0" strokeWidth={0} />
      <span className={`${s[1]} font-bold tabular`}>{value.toFixed(1)}</span>
      {votes ? <span className="text-[12px] text-[var(--dust)] tabular">({formatVotes(votes)})</span> : null}
    </span>
  )
}
