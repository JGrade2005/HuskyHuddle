import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import { LOCATION_COORDINATES } from '../services/locations'
import type { StudyGroup, StudyLocation } from '../types/studyGroup'
import { STUDY_LOCATIONS } from '../types/studyGroup'
import MapPinIcon from './MapPinIcon'

interface CampusMapProps {
  groups: StudyGroup[]
  now: number
  selectedLocation: string
  onSelectLocation: (location: string) => void
}

export default function CampusMap({
  groups,
  now,
  selectedLocation,
  onSelectLocation,
}: CampusMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const [tileError, setTileError] = useState(false)

  const spots = useMemo(
    () =>
      STUDY_LOCATIONS.map((name) => {
        const meetings = groups.filter(
          (group) => group.location === name && Date.parse(group.endsAt) > now,
        )
        const seats = meetings.reduce(
          (total, group) =>
            total +
            (Date.parse(group.startsAt) > now ? group.capacity - group.memberIds.length : 0),
          0,
        )
        return { name, seats, count: meetings.length }
      }),
    [groups, now],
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
      const status = spot.seats > 0 ? 'open' : spot.count > 0 ? 'full' : 'quiet'
      const label = `${spot.name}: ${spot.seats} open group seats, ${spot.count} groups. Show groups at this location.`
      const icon = L.divIcon({
        className: 'campus-marker-container',
        html: `<span class="campus-marker ${status} ${selected ? 'selected' : ''}">${spot.seats}</span>`,
        iconSize: [42, 42],
        iconAnchor: [21, 21],
      })
      const tooltip = document.createElement('span')
      tooltip.textContent = label
      const marker = L.marker(LOCATION_COORDINATES[spot.name], {
        icon,
        title: label,
        alt: label,
        keyboard: true,
      })
        .bindTooltip(tooltip, { direction: 'top' })
        .addTo(markers)
      marker.on('click', () => onSelectLocation(selected ? '' : spot.name))
    }
    return () => {
      markers.remove()
    }
  }, [spots, selectedLocation, onSelectLocation])

  useEffect(() => {
    if (selectedLocation && selectedLocation in LOCATION_COORDINATES) {
      map.current?.panTo(LOCATION_COORDINATES[selectedLocation as StudyLocation])
    }
  }, [selectedLocation])

  function resetMap() {
    onSelectLocation('')
    map.current?.setView([41.8071, -72.2531], 17)
  }

  return (
    <section id="campus-map" className="map-section" aria-labelledby="map-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Explore Storrs</p>
          <h2 id="map-heading">Find a place to huddle</h2>
        </div>
        <button type="button" className="button secondary" onClick={resetMap}>
          Show campus
        </button>
      </div>
      <p className="muted">
        Select a pin to see groups meeting there. Numbers show open seats in upcoming groups.
      </p>
      <div className="map-legend">
        <span>
          <i className="legend-dot open" />
          Open seats
        </span>
        <span>
          <i className="legend-dot full" />
          Full or started
        </span>
        <span>
          <i className="legend-dot quiet" />
          No matching groups
        </span>
      </div>
      {tileError && (
        <p className="error" role="status">
          Map tiles could not load. You can still choose locations below and browse groups.
        </p>
      )}
      <div
        ref={container}
        className="campus-map"
        role="region"
        aria-label="Interactive UConn campus map. Use the location buttons below as a keyboard-accessible alternative."
      />
      <div className="location-strip" role="group" aria-label="Campus meeting locations">
        {spots.map((spot) => (
          <button
            type="button"
            key={spot.name}
            className={`location-option ${selectedLocation === spot.name ? 'selected' : ''}`}
            aria-pressed={selectedLocation === spot.name}
            onClick={() => onSelectLocation(selectedLocation === spot.name ? '' : spot.name)}
          >
            <MapPinIcon />
            <span>
              {spot.name}
              <small>
                {spot.seats} open seats / {spot.count} {spot.count === 1 ? 'group' : 'groups'}
              </small>
            </span>
          </button>
        ))}
      </div>
      {selectedLocation && (
        <p className="map-selection" role="status">
          Showing {selectedLocation}. <a href="#groups-heading">View matching groups below</a>
        </p>
      )}
      <p className="field-hint">
        Building-level meeting points, not room reservations or live occupancy. Counts follow your
        search, date, and group-view filters.
      </p>
    </section>
  )
}
