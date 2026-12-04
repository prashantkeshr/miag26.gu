import { useSyncExternalStore } from 'react'
import { getIndexVersion, subscribeIndex } from '@/services/searchEngine'

/**
 * Re-renders when the film index grows (it loads in two parts). Add the returned number to the
 * dependency list of any useMemo that reads from the catalogue.
 */
export function useCatalogVersion() {
  return useSyncExternalStore(subscribeIndex, getIndexVersion, getIndexVersion)
}
