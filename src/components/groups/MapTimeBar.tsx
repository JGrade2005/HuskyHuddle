import { formatUConnInput, parseUConnInput } from '../../services/groupFormTime'
import type { GroupView } from '../../types/groupDiscovery'
import { MARKER_DESIGNS, markerTypeOrDefault } from '../../types/markerTypes'

// The map time bar from the design canvas (resources/ui-demo/source/Map.dc.html). It picks a day
// and a time from 7:00 AM to 11:45 PM in UConn time. The map then shows groups that are running at
// that time or start within the next two hours.
export const TIME_BAR_START = 7 * 60
export const TIME_BAR_END = 23 * 60 + 45
const SOON_WINDOW = 2 * 60 * 60 * 1000

export function uconnDay(timestamp: number) {
  return formatUConnInput(new Date(timestamp).toISOString()).slice(0, 10)
}

export function uconnMinute(timestamp: number) {
  const local = formatUConnInput(new Date(timestamp).toISOString())
  return Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16))
}

export function snapMinute(minute: number) {
  return Math.min(TIME_BAR_END, Math.max(TIME_BAR_START, Math.ceil(minute / 15) * 15))
}

export function timeAt(day: string, minute: number) {
  const hour = String(Math.floor(minute / 60)).padStart(2, '0')
  const rest = String(minute % 60).padStart(2, '0')
  return Date.parse(parseUConnInput(`${day}T${hour}:${rest}`))
}

export function onMapAt(group: GroupView, at: number) {
  const start = Date.parse(group.startsAt)
  const end = Date.parse(group.endsAt)
  return (start <= at && at < end) || (start > at && start - at <= SOON_WINDOW)
}

export function nextDays(today: string, count = 7) {
  return Array.from({ length: count }, (_, offset) => {
    const day = new Date(`${today}T12:00:00Z`)
    day.setUTCDate(day.getUTCDate() + offset)
    return day.toISOString().slice(0, 10)
  })
}

export function dayLabel(day: string, style: 'short' | 'long' = 'long') {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    ...(style === 'long' ? { month: 'short' } : {}),
    day: 'numeric',
  }).format(new Date(`${day}T12:00:00Z`))
}

export function minuteLabel(minute: number) {
  const hour = Math.floor(minute / 60)
  const rest = minute % 60
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(rest).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

const percent = (minute: number) =>
  Math.min(100, Math.max(0, ((minute - TIME_BAR_START) / (TIME_BAR_END - TIME_BAR_START)) * 100))

// Packs meetings into as few rows as possible so the strip stays short on busy days.
function lanes(groups: GroupView[]) {
  const ends: number[] = []
  return groups.map((group) => {
    const start = Date.parse(group.startsAt)
    let lane = ends.findIndex((end) => end <= start)
    if (lane < 0) lane = ends.length
    ends[lane] = Date.parse(group.endsAt)
    return lane
  })
}

export default function MapTimeBar({
  groups,
  today,
  day,
  minute,
  clock,
  live,
  onDay,
  onMinute,
  onNow,
  hint = 'The map shows groups meeting at this time or starting within two hours. The list shows the whole day.',
}: {
  groups: GroupView[]
  today: string
  day: string
  minute: number
  clock: number
  live: boolean
  onDay: (day: string) => void
  onMinute: (minute: number) => void
  onNow: () => void
  hint?: string
}) {
  const days = nextDays(today)
  const dayGroups = groups
    .filter((group) => uconnDay(Date.parse(group.startsAt)) === day)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const rows = lanes(dayGroups)
  const rowCount = Math.max(2, ...rows.map((row) => row + 1))
  const nowMinute = uconnMinute(clock)
  const timeLabel = minuteLabel(live ? nowMinute : minute)
  const minutesOn = (iso: string) =>
    uconnDay(Date.parse(iso)) === day ? uconnMinute(Date.parse(iso)) : 24 * 60
  return (
    <section className="hh-time-bar" aria-label="Day and time shown on the map">
      <div className="hh-time-bar-top">
        <div className="hh-time-days" role="group" aria-label="Day shown on the map">
          {days.map((option, index) => {
            const count = groups.filter(
              (group) => uconnDay(Date.parse(group.startsAt)) === option,
            ).length
            return (
              <button
                type="button"
                key={option}
                aria-pressed={option === day}
                aria-label={`${index === 0 ? 'Today' : dayLabel(option)}, ${count} ${count === 1 ? 'group' : 'groups'}`}
                onClick={() => onDay(option)}
              >
                <span>{index === 0 ? 'Today' : dayLabel(option, 'short')}</span>
                <span className="hh-time-count">{count}</span>
              </button>
            )
          })}
        </div>
        <div className="hh-time-current">
          <strong>
            {dayLabel(day)} · {timeLabel}
          </strong>
          {live ? (
            <span className="hh-time-live">
              <span aria-hidden="true" />
              Now
            </span>
          ) : (
            <button type="button" className="hh-time-back" onClick={onNow}>
              Back to now
            </button>
          )}
        </div>
      </div>
      <div className="hh-time-track">
        <div className="hh-time-strip" aria-hidden="true" style={{ height: `${rowCount * 8}px` }}>
          {dayGroups.map((group, index) => {
            const start = uconnMinute(Date.parse(group.startsAt))
            const end = minutesOn(group.endsAt)
            return (
              <span
                key={group.id}
                title={`${group.title}, ${minuteLabel(start)}`}
                style={{
                  left: `${percent(start)}%`,
                  width: `${Math.max(1, percent(end) - percent(start))}%`,
                  top: `${rows[index] * 8}px`,
                  background: MARKER_DESIGNS[markerTypeOrDefault(group.markerType)].color,
                }}
              />
            )
          })}
          {day === today && nowMinute >= TIME_BAR_START && nowMinute <= TIME_BAR_END && (
            <span className="hh-time-now-line" style={{ left: `${percent(nowMinute)}%` }} />
          )}
          <span
            className="hh-time-cursor"
            style={{ left: `${percent(live ? nowMinute : minute)}%` }}
          />
        </div>
        <input
          className="hh-time-range"
          type="range"
          min={TIME_BAR_START}
          max={TIME_BAR_END}
          step={15}
          value={minute}
          aria-label="Time shown on the map"
          aria-valuetext={`${dayLabel(day)}, ${timeLabel}`}
          onChange={(event) => onMinute(Number(event.target.value))}
        />
        <div className="hh-time-axis" aria-hidden="true">
          {[420, 600, 780, 960, 1140, 1320].map((mark) => (
            <span key={mark} style={{ left: `${percent(mark)}%` }}>
              {minuteLabel(mark).replace(':00', '')}
            </span>
          ))}
        </div>
      </div>
      <p className="hh-hint">{hint}</p>
    </section>
  )
}
