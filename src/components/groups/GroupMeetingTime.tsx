export default function GroupMeetingTime({
  startsAt,
  endsAt,
  compact = false,
}: {
  startsAt: string
  endsAt: string
  compact?: boolean
}) {
  if (compact) {
    const date = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
    }).format(new Date(startsAt))
    const endDate = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
    }).format(new Date(endsAt))
    const time = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: '2-digit',
    })
    return (
      <span title="UConn time (America/New_York)">
        <time dateTime={startsAt}>
          {date}, {time.format(new Date(startsAt))}
        </time>{' '}
        to{' '}
        <time dateTime={endsAt}>
          {endDate !== date ? `${endDate}, ` : ''}
          {time.format(new Date(endsAt))}
        </time>
      </span>
    )
  }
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
