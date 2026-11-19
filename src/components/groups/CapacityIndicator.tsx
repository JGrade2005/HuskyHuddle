export default function CapacityIndicator({
  memberCount,
  capacity,
}: {
  memberCount: number
  capacity: number
}) {
  const seats = Array.from({ length: capacity }, (_, index) => index + 1)
  return (
    <div
      className="hh-capacity"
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
