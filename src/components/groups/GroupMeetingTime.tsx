export default function GroupMeetingTime({
  startsAt,
  endsAt,
}: {
  startsAt: string
  endsAt: string
}) {
  const start = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(startsAt))
  const end = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(endsAt))
  return (
    <span>
      <time dateTime={startsAt}>{start}</time> to <time dateTime={endsAt}>{end}</time>{' '}
      <span className="hh-hint">(UConn time)</span>
    </span>
  )
}
