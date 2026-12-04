import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

interface SectionHeaderProps {
  title: string
  description?: string
  href?: string
  aside?: ReactNode
}

export function SectionHeader({ title, description, href, aside }: SectionHeaderProps) {
  const heading = <h2 className="section-title">{title}{href && <ChevronRight size={26} className="transition-transform duration-300 group-hover:translate-x-1" />}</h2>
  return (
    <div className="flex items-end justify-between gap-4 mb-5">
      <div className="min-w-0">
        {href ? <Link to={href} className="group inline-block hover:text-[var(--tungsten)] transition-colors">{heading}</Link> : heading}
        {description && <p className="text-[var(--dust)] text-sm mt-2 ml-4">{description}</p>}
      </div>
      {aside}
    </div>
  )
}
