import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import { useLocations } from '../hooks/useLocations'
import { markerMarkup } from '../services/markerPresentation'
import { useMapStyle } from '../settings/preferences'
import type { GroupView } from '../types/groupDiscovery'
import { MARKER_DESIGNS, markerTypeOrDefault } from '../types/markerTypes'
import type { StudyGroup } from '../types/studyGroup'
import { locationLabel } from './groups/GroupLocation'
import MapPinIcon from './MapPinIcon'

interface CampusMapProps {
  groups: StudyGroup[] | GroupView[]
  now: number
  selectedLocation: string
  onSelectLocation: (location: string) => void
  compact?: boolean
}

export default function CampusMap({
  groups,
  now,
  selectedLocation,
  onSelectLocation,
  compact = false,
}: CampusMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapStyle = useMapStyle()
  // The map, how to place a latitude and longitude on it, how to return to the default view, and
  // (pixel map only) the building labels. Each map style (Settings) builds its own Leaflet map,
  // so these change when the style changes.
  const [view, setView] = useState<{
    map: L.Map
    place: (position: [number, number]) => L.LatLngExpression
    reset: () => void
    labels?: (places: { name: string; latitude: number; longitude: number }[]) => L.Layer
  } | null>(null)
  const [tileError, setTileError] = useState(false)
  const places = useLocations()

  const spots = useMemo(
    () =>
      places.locations.map(({ name, latitude, longitude }) => {
        const meetings = groups.filter(
          (group) =>
            group.location === name &&
            group.status !== 'cancelled' &&
            Date.parse(group.endsAt) > now,
        )
        const seats = meetings.reduce(
          (total, group) =>
            total +
            ('availableSpots' in group
              ? group.availableSpots
              : group.capacity - group.memberIds.length),
          0,
        )
        const nextMeeting = [...meetings].sort(
          (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id),
        )[0]
        return {
          type: markerTypeOrDefault(nextMeeting?.markerType),
          name,
          position: [latitude, longitude] as [number, number],
          seats,
          count: meetings.length,
          own: meetings.some((group) => 'viewer' in group && group.viewer.isOrganizer),
          soon:
            meetings.length === 1 &&
            Date.parse(meetings[0].startsAt) > now &&
            Date.parse(meetings[0].startsAt) - now <= 7200000
              ? new Intl.DateTimeFormat('en-US', {
                  timeZone: 'America/New_York',
                  hour: 'numeric',
                  minute: '2-digit',
                }).format(new Date(meetings[0].startsAt))
              : '',
        }
      }),
    [places.locations, groups, now],
  )

  useEffect(() => {
    const element = container.current
    if (!element) return
    let cancelled = false
    let created: L.Map | null = null
    let observer: ResizeObserver | null = null
    setTileError(false)
    const ready = (next: NonNullable<typeof view>) => {
      created = next.map
      observer = new ResizeObserver(() => next.map.invalidateSize())
      observer.observe(element)
      setView(next)
    }
    if (mapStyle === 'osm') {
      const campus: L.LatLngExpression = [41.8071, -72.2531]
      const instance = L.map(element, { scrollWheelZoom: false }).setView(campus, 17)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      })
        .on('tileerror', () => setTileError(true))
        .addTo(instance)
      ready({
        map: instance,
        place: (position) => position,
        reset: () => instance.setView(campus, 17),
      })
    } else {
      // The pixel map data is a separate download, loaded only when this style is on screen.
      import('../services/pixelMap')
        .then(({ createPixelMap, pixelLabels, pixelLatLng }) => {
          if (cancelled) return
          const { map: instance, reset } = createPixelMap(element)
          ready({
            map: instance,
            place: (position) => pixelLatLng(...position),
            reset,
            labels: pixelLabels,
          })
        })
        .catch(() => {
          if (!cancelled) setTileError(true)
        })
    }
    return () => {
      cancelled = true
      observer?.disconnect()
      created?.remove()
      setView(null)
    }
  }, [mapStyle])

  useEffect(() => {
    if (!view) return
    const markers = L.layerGroup().addTo(view.map)
    for (const spot of spots) {
      const selected = selectedLocation === spot.name
      const label = `${locationLabel(spot.name)}: ${spot.count ? `${MARKER_DESIGNS[spot.type].label}${spot.count > 1 ? ' (next group)' : ''}, ` : ''} ${spot.seats} open spots, ${spot.count} groups${spot.own ? ', includes your group' : ''}. Show groups at this location.`
      const icon = L.divIcon({
        className: 'hh-leaflet-marker',
        html: spot.count
          ? markerMarkup({ ...spot, selected })
          : '<span class="hh-empty-location" aria-hidden="true"></span>',
        iconSize: [44, 44],
        iconAnchor: [20, 40],
      })
      const tooltip = document.createElement('span')
      tooltip.textContent = label
      const marker = L.marker(view.place(spot.position), {
        icon,
        title: label,
        alt: label,
        keyboard: true,
      })
        .bindTooltip(tooltip, { direction: 'top' })
        .addTo(markers)
      marker.on('click', () => onSelectLocation(selected ? '' : spot.name))
      marker.on('keydown', (event: L.LeafletKeyboardEvent) => {
        if (event.originalEvent.key === 'Enter' || event.originalEvent.key === ' ') {
          L.DomEvent.stop(event.originalEvent)
          onSelectLocation(selected ? '' : spot.name)
        }
      })
    }
    return () => {
      markers.remove()
    }
  }, [view, spots, selectedLocation, onSelectLocation])

  const selectedPlace = places.byName(selectedLocation)
  useEffect(() => {
    if (view && selectedPlace)
      view.map.panTo(view.place([selectedPlace.latitude, selectedPlace.longitude]))
  }, [view, selectedPlace])

  // Building names on the pixel map. The street map tiles already name every building.
  const { locations } = places
  useEffect(() => {
    if (!view?.labels) return
    const layer = view.labels(locations).addTo(view.map)
    return () => {
      layer.remove()
    }
  }, [view, locations])

  function resetMap() {
    onSelectLocation('')
    view?.reset()
  }

  return (
    <section
      id="campus-map"
      className={`hh-campus-map ${compact ? 'hh-map-compact' : ''}`}
      aria-label="Campus study locations"
    >
      <button type="button" className="hh-map-reset" onClick={resetMap}>
        Show campus
      </button>
      {tileError && (
        <p className="hh-notice hh-map-tile-error" role="status">
          {mapStyle === 'osm' ? 'Map tiles' : 'The pixel map'} could not load. You can still choose
          locations below and browse groups, or switch the map style in{' '}
          <a href="#/settings">Settings</a>.
        </p>
      )}
      {places.error && (
        <p className="hh-notice hh-map-tile-error" role="alert">
          {places.error}{' '}
          <button type="button" className="hh-text-button" onClick={() => void places.retry()}>
            Retry
          </button>
        </p>
      )}
      {places.loading && (
        <p className="hh-hint" role="status">
          Loading campus locations…
        </p>
      )}
      <div
        ref={container}
        className="hh-map-canvas"
        role="region"
        aria-label="Interactive UConn campus map. Use the location buttons below as a keyboard-accessible alternative."
      />
      <div className="hh-location-strip" role="group" aria-label="Campus meeting locations">
        {spots.map((spot) => (
          <button
            type="button"
            key={spot.name}
            className={`hh-location-option ${selectedLocation === spot.name ? 'selected' : ''}`}
            aria-pressed={selectedLocation === spot.name}
            onClick={() => onSelectLocation(selectedLocation === spot.name ? '' : spot.name)}
          >
            <MapPinIcon />
            <span>
              {locationLabel(spot.name)}
              <small>
                {spot.seats} open seats / {spot.count} {spot.count === 1 ? 'group' : 'groups'}
              </small>
            </span>
          </button>
        ))}
      </div>
      {selectedLocation && (
        <p className="hh-map-selection" role="status">
          Showing {locationLabel(selectedLocation)}.
        </p>
      )}
      <p className="hh-hint hh-map-footnote">
        Building-level meeting points, not room reservations or live occupancy. Counts follow your
        search, date, and group-view filters.
      </p>
    </section>
  )
}
