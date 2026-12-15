import { useLocations } from '../../hooks/useLocations'
import { floorPlanFor, levelName } from '../../services/floorPlans'
import MapPinIcon from '../MapPinIcon'

export function locationLabel(location: string) {
  return location === 'Oak Hall' ? 'Susan V. Herbst Hall (formerly Oak Hall)' : location
}

export default function GroupLocation({ location }: { location: string }) {
  const place = useLocations().byName(location)
  // A building missing from the current list (for example a browser-local group while
  // locations come from the API) shows its name without a map link instead of failing.
  if (!place) {
    return (
      <span className="hh-group-location">
        <MapPinIcon />
        {locationLabel(location)}
      </span>
    )
  }
  const { latitude, longitude } = place
  return (
    <a
      className="hh-group-location"
      href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=18/${latitude}/${longitude}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`${locationLabel(location)} on OpenStreetMap (opens in a new tab)`}
    >
      <MapPinIcon />
      {locationLabel(location)}
    </a>
  )
}

// The floor and spot inside the building, with a link to the floor plan when there is one.
export function GroupSpot({
  group,
}: {
  group: { id: string; location: string; floor?: string; roomSpot?: string }
}) {
  const plan = floorPlanFor(group.location)
  const text = [plan && group.floor ? levelName(plan, group.floor) : '', group.roomSpot]
    .filter(Boolean)
    .join(', ')
  if (!text && !plan) return null
  return (
    <span className="hh-group-spot">
      {text && <span>{text}</span>}
      {plan && (
        <a
          href={`#/indoor?${new URLSearchParams({ building: group.location, group: group.id }).toString()}`}
        >
          Floor plan
        </a>
      )}
    </span>
  )
}
