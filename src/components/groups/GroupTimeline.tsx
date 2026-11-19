import { formatUConnInput } from '../../services/groupFormTime'
import type { GroupView } from '../../types/groupDiscovery'

export default function GroupTimeline({ groups, date }: { groups: GroupView[]; date: string }) {
  const day = date || formatUConnInput(new Date().toISOString()).slice(0, 10)
  const meetings = groups.filter((group) => formatUConnInput(group.startsAt).startsWith(day))
  const minutes = (iso: string) => {
    const local = formatUConnInput(iso)
    return Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16))
  }
  return (
    <section className="hh-timeline" aria-label="Meeting schedule preview">
      <div className="hh-timeline-heading">
        <strong>
          {new Intl.DateTimeFormat('en-US', {
            timeZone: 'UTC',
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }).format(new Date(`${day}T12:00:00Z`))}{' '}
          · UConn time
        </strong>
        <span className="hh-hint">Schedule preview. Use date and time filters to browse.</span>
      </div>
      <div className="hh-timeline-bars" aria-hidden="true">
        {meetings.map((group) => (
          <span
            key={group.id}
            title={group.title}
            style={{
              left: `${Math.max(0, Math.min(100, ((minutes(group.startsAt) - 420) / 1020) * 100))}%`,
              width: `${Math.max(1, Math.min(100, ((minutes(group.endsAt) - minutes(group.startsAt)) / 1020) * 100))}%`,
            }}
          />
        ))}
      </div>
      <div className="hh-timeline-axis" aria-hidden="true">
        <span>7 AM</span>
        <span>10 AM</span>
        <span>1 PM</span>
        <span>4 PM</span>
        <span>7 PM</span>
        <span>10 PM</span>
      </div>
      <span className="hh-visually-hidden">
        {meetings.length} scheduled groups on this date. The group list provides meeting times.
      </span>
    </section>
  )
}
