import type { MarkerType } from '../../types/markerTypes'
import { markerStyle } from './GroupMarker'
export default function CapacityIndicator({
  memberCount,
  capacity,
  markerType,
}: {
  memberCount: number
  capacity: number
  markerType?: MarkerType
}) {
  const seats = Array.from({ length: capacity }, (_, index) => index + 1)
  return (
    <div
      className="hh-capacity"
      style={markerStyle(markerType)}
      role="img"
      aria-label={`${memberCount} of ${capacity} spots filled, ${capacity - memberCount} spots available`}
    >
      <span className="hh-capacity-boxes" aria-hidden="true">
        {seats.map((seat) => (
          <span key={seat} className={seat <= memberCount ? 'is-filled' : ''} />
        ))}
      </span>
      <span aria-hidden="true">
        {memberCount} of {capacity} spots filled
      </span>
    </div>
  )
}
