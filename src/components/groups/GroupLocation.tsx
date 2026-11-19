import { LOCATION_COORDINATES } from '../../services/locations'
import type { StudyLocation } from '../../types/studyGroup'
import MapPinIcon from '../MapPinIcon'

export function locationLabel(location: StudyLocation) {
  return location === 'Oak Hall' ? 'Susan V. Herbst Hall (formerly Oak Hall)' : location
}

export default function GroupLocation({ location }: { location: StudyLocation }) {
  const [latitude, longitude] = LOCATION_COORDINATES[location]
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
