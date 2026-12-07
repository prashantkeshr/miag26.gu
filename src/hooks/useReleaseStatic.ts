import { useEffect } from 'react'
import { holdStatic, releaseStatic } from '@/app/staticHandoff'

/**
 * Swap the app in for the prerendered page once this page has drawn its data.
 * `failed` keeps the prerendered page on screen instead of replacing it with an error.
 */
export function useReleaseStatic(ready: boolean, failed = false): void {
  useEffect(() => {
    if (failed) holdStatic()
    else if (ready) releaseStatic()
  }, [ready, failed])
}
