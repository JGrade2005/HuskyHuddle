import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import { useLocations } from '../hooks/useLocations'
import { markerMarkup } from '../services/markerPresentation'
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
  const map = useRef<L.Map | null>(null)
  const [tileError, setTileError] = useState(false)
  const places = useLocations()

  const spots = useMemo(
    () =>
      places.locations.map(({ name, latitude, longitude }) => {
        const meetings = groups.filter(
          (group) =>
            group.location === name &&
            group.status !== 'cancelled' &&
            Date.parse(group.startsAt) > now,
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
            meetings.length === 1 && Date.parse(meetings[0].startsAt) - now <= 7200000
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
    if (!container.current) return
    const instance = L.map(container.current, { scrollWheelZoom: false }).setView(
      [41.8071, -72.2531],
      17,
    )
    map.current = instance
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
      .on('tileerror', () => setTileError(true))
      .addTo(instance)
    const observer = new ResizeObserver(() => instance.invalidateSize())
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      instance.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const markers = L.layerGroup().addTo(instance)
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
      const marker = L.marker(spot.position, {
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
  }, [spots, selectedLocation, onSelectLocation])

  const selectedPlace = places.byName(selectedLocation)
  useEffect(() => {
    if (selectedPlace) map.current?.panTo([selectedPlace.latitude, selectedPlace.longitude])
  }, [selectedPlace])

  function resetMap() {
    onSelectLocation('')
    map.current?.setView([41.8071, -72.2531], 17)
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
          Map tiles could not load. You can still choose locations below and browse groups.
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
