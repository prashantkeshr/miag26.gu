import { useEffect, useState } from 'react'

/**
 * The page section being read, for the sticky "On this page" nav: the last section whose top has
 * passed a line a third of the way down the screen. Works with a side column (its sections only win
 * once their own top passes the line) and after jumps, unlike change-only intersection events.
 */
export function useActiveSection(ids: string[], ready: unknown) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      // At the very bottom the last sections can't scroll up to the line: count anything on screen
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const line = atEnd ? window.innerHeight * 0.9 : window.innerHeight * 0.34
      let best = ids[0]
      let bestTop = -Infinity
      for (const id of ids) {
        const top = document.getElementById(id)?.getBoundingClientRect().top
        if (top !== undefined && top <= line && top > bestTop) { best = id; bestTop = top }
      }
      setActive(best)
    }
    const onScroll = () => { frame ||= requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [ids, ready])
  return active
}
