import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface RailProps {
  children: ReactNode
  /** CSS width of each column, e.g. 'clamp(140px, 15vw, 200px)' */
  itemWidth: string
  gap?: number
  label: string
}

export function Rail({ children, itemWidth, gap = 16, label }: RailProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 })
  }, [])

  useEffect(() => {
    measure()
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, children])

  const page = (dir: 1 | -1) => {
    const el = ref.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85 })
  }

  const fade = `linear-gradient(90deg, ${edges.start ? '#000' : 'transparent'} 0, #000 48px, #000 calc(100% - 48px), ${edges.end ? '#000' : 'transparent'} 100%)`

  return (
    <div className="rail-wrap relative">
      <button className="rail-arrow left-0 -translate-x-1/3" onClick={() => page(-1)} disabled={edges.start} aria-label={`Scroll ${label} left`}>
        <ChevronLeft size={26} />
      </button>
      <div
        ref={ref}
        onScroll={measure}
        className="rail"
        role="list"
        aria-label={label}
        style={{ gridAutoColumns: itemWidth, gap, maskImage: fade, WebkitMaskImage: fade }}
      >
        {children}
      </div>
      <button className="rail-arrow right-0 translate-x-1/3" onClick={() => page(1)} disabled={edges.end} aria-label={`Scroll ${label} right`}>
        <ChevronRight size={26} />
      </button>
    </div>
  )
}
