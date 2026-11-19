import { formatUConnInput } from '../../services/groupFormTime'

export default function GroupDayChips({
  date,
  onChange,
}: {
  date: string
  onChange: (value: string) => void
}) {
  const today = formatUConnInput(new Date().toISOString()).slice(0, 10)
  const days = Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(`${today}T12:00:00Z`)
    day.setUTCDate(day.getUTCDate() + offset)
    return {
      date: day.toISOString().slice(0, 10),
      label:
        offset === 0
          ? 'Today'
          : new Intl.DateTimeFormat('en-US', {
              weekday: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            }).format(day),
    }
  })
  return (
    <div className="hh-day-chips" role="group" aria-label="Meeting day">
      <button type="button" aria-pressed={!date} onClick={() => onChange('')}>
        All upcoming
      </button>
      {days.map((day) => (
        <button
          type="button"
          key={day.date}
          aria-pressed={date === day.date}
          onClick={() => onChange(day.date)}
        >
          {day.label}
        </button>
      ))}
    </div>
  )
}
