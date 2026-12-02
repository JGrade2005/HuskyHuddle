import { useCallback, useEffect, useState } from 'react'
import { onMapAt, snapMinute, timeAt, uconnDay, uconnMinute } from '../components/groups/MapTimeBar'
import type { GroupView } from '../types/groupDiscovery'

// Day and time state for MapTimeBar, shared by the campus map and the floor plans. With no time
// picked, the bar follows the clock ("Now"). Days are YYYY-MM-DD in UConn time.
export function useTimeBar(groups: GroupView[], initialDay = '') {
  const [clock, setClock] = useState(Date.now)
  const [chosenDay, setChosenDay] = useState(initialDay)
  const [chosenMinute, setChosenMinute] = useState<number | null>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const today = uconnDay(clock)
  // A day picked earlier can pass at midnight, so past days fall back to today.
  const day = chosenDay.localeCompare(today) > 0 ? chosenDay : today
  const dayGroups = groups.filter((group) => uconnDay(Date.parse(group.startsAt)) === day)
  const live = chosenMinute === null && day === today
  const firstStart = (list: GroupView[]) =>
    list[0] ? snapMinute(uconnMinute(Date.parse(list[0].startsAt))) : 12 * 60
  const minute =
    chosenMinute ?? (day === today ? snapMinute(uconnMinute(clock)) : firstStart(dayGroups))
  const at = live ? clock : timeAt(day, minute) || clock

  function pickDay(next: string) {
    const isToday = next === uconnDay(Date.now())
    setChosenDay(isToday ? '' : next)
    setChosenMinute(
      isToday
        ? null
        : firstStart(groups.filter((group) => uconnDay(Date.parse(group.startsAt)) === next)),
    )
  }

  // Moves the bar to a group's day and start time so the group is on the map.
  const jumpTo = useCallback((group: GroupView) => {
    const now = Date.now()
    const start = Date.parse(group.startsAt)
    const groupDay = uconnDay(start)
    const showsNow = groupDay === uconnDay(now) && onMapAt(group, now)
    setChosenDay(groupDay === uconnDay(now) ? '' : groupDay)
    setChosenMinute(showsNow ? null : snapMinute(uconnMinute(start)))
  }, [])

  function backToNow() {
    setChosenDay('')
    setChosenMinute(null)
  }

  return {
    at,
    day,
    dayGroups,
    live,
    jumpTo,
    onMap: (group: GroupView) => onMapAt(group, at),
    bar: {
      today,
      day,
      minute,
      clock,
      live,
      onDay: pickDay,
      onMinute: setChosenMinute,
      onNow: backToNow,
    },
  }
}
