import { useCallback, useEffect, useRef, useState } from 'react'
import { groupsSource, locationLoader } from '../services/locationService.ts'
import { LOCAL_LOCATIONS } from '../services/locations.ts'
import type { CampusLocation } from '../types/location'

const local = groupsSource() === 'local'

// Campus locations for pickers and map pins. Local mode returns the built-in list immediately;
// API mode loads GET /api/locations once per session and shares it between components.
export function useLocations() {
  const [locations, setLocations] = useState<CampusLocation[]>(() =>
    local ? [...LOCAL_LOCATIONS] : [],
  )
  const [loading, setLoading] = useState(!local)
  const [error, setError] = useState('')
  const mounted = useRef(true)

  const load = useCallback(async () => {
    if (local) return
    setLoading(true)
    setError('')
    try {
      const loaded = await locationLoader.load()
      if (mounted.current) setLocations(loaded)
    } catch (reason) {
      if (mounted.current)
        setError(
          reason instanceof Error
            ? reason.message
            : 'Campus locations could not be loaded. Please try again.',
        )
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
    }
  }, [load])

  const byName = useCallback(
    (name: string) => locations.find((location) => location.name === name),
    [locations],
  )

  return { locations, loading, error, retry: load, byName }
}
