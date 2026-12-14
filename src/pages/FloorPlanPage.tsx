import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from 'react'
import sleepingHusky from '../../resources/ui-demo/source/sleeping-husky.svg'
import { PlanAreas, PlanPin } from '../components/floorplans/FloorPlanDrawing'
import PlanViewport from '../components/floorplans/PlanViewport'
import DiscoveryGroupCard from '../components/groups/DiscoveryGroupCard'
import MapTimeBar, { uconnDay } from '../components/groups/MapTimeBar'
import { useGroupResults } from '../hooks/useGroupResults'
import { useTimeBar } from '../hooks/useTimeBar'
import {
  type AreaKind,
  FLOOR_PLANS,
  type FloorPlan,
  findLevel,
  floorPlanFor,
  levelName,
  type PinCheck,
  placePin,
} from '../services/floorPlans'
import { formatUConnInput } from '../services/groupFormTime'

const LEGEND: [AreaKind, string][] = [
  ['open', 'Open seating: meet anywhere'],
  ['study', 'Study area or lounge'],
  ['group', 'Group study or meeting room'],
  ['booth', 'Study booth'],
  ['bookable', 'Meeting room (book ahead)'],
  ['room', 'Classroom or service'],
  ['stacks', 'Book stacks'],
  ['core', 'Stairs, elevators, restrooms'],
  ['staff', 'Staff only'],
  ['void', 'Open to the floor below'],
]

interface Draft {
  x: number
  y: number
  check: PinCheck
}

// A group is on the plan when it has a floor and a pin.
function isPlaced(group: { floor?: string; pinX?: number; pinY?: number }) {
  return Boolean(group.floor) && group.pinX !== undefined && group.pinY !== undefined
}

function readParams() {
  const params = new URLSearchParams(window.location.hash.split('?')[1])
  const plan = floorPlanFor(params.get('building') ?? '') ?? FLOOR_PLANS[0]
  const level = params.get('level') ?? ''
  const date = params.get('date') ?? ''
  return {
    plan,
    level: findLevel(plan, level) ? level : plan.defaultLevel,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    group: params.get('group') ?? '',
  }
}

// Link to the create form with the building, floor, spot, pin, and (when a later time is
// picked on the time bar) the start time filled in.
function createLink(plan: FloorPlan, level: string, draft: Draft, at: number, live: boolean) {
  const params = new URLSearchParams({
    location: plan.location,
    floor: level,
    x: String(draft.x),
    y: String(draft.y),
  })
  if (draft.check.ok) params.set('spot', draft.check.area)
  if (!live && at > Date.now() + 5 * 60 * 1000)
    params.set('start', formatUConnInput(new Date(at).toISOString()))
  return `#/groups/new?${params.toString()}`
}

export default function FloorPlanPage() {
  const [initial] = useState(readParams)
  const [location, setLocation] = useState(initial.plan.location)
  const plan = floorPlanFor(location) ?? FLOOR_PLANS[0]
  const [levelCode, setLevelCode] = useState(initial.level)
  const level = findLevel(plan, levelCode) ?? plan.levels[0]
  const [selectedId, setSelectedId] = useState(initial.group)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [keyboardNote, setKeyboardNote] = useState(false)
  const pendingJump = useRef(initial.group)
  const result = useGroupResults('discover')
  const buildingGroups = result.groups.filter((group) => group.location === plan.location)
  const time = useTimeBar(buildingGroups, initial.date)
  const { jumpTo } = time
  // The plan shows every group left on the chosen day: solid pins for groups meeting at the
  // chosen time, dashed pins with a start time for later ones. Ended groups drop off.
  const shown = time.dayGroups.filter((group) => Date.parse(group.endsAt) > time.at)
  const pinned = shown.filter((group) => isPlaced(group) && group.floor === level.code)
  const elsewhere = shown.filter((group) => !isPlaced(group))
  const selected = buildingGroups.find((group) => group.id === selectedId)
  // When a building opens with nothing left on the chosen day, move to the next day with groups
  // and to a floor that has pins, so the plan is not empty. Runs once per building.
  const positioned = useRef(new Set<string>(initial.group ? [initial.plan.location] : []))
  const [positionRun, setPositionRun] = useState(0)
  const lastPositionRun = useRef(0)
  const { loading } = result
  const { onDay } = time.bar
  useEffect(() => {
    // A new run (after sample groups load) positions this building again.
    if (positionRun !== lastPositionRun.current) {
      lastPositionRun.current = positionRun
      positioned.current.delete(location)
    }
    if (loading || pendingJump.current || positioned.current.has(location)) return
    positioned.current.add(location)
    const now = Date.now()
    const upcoming = buildingGroups
      .filter((group) => Date.parse(group.endsAt) > now)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    const onChosenDay = upcoming.filter(
      (group) => uconnDay(Date.parse(group.startsAt)) === time.day,
    )
    const firstPlaced = upcoming.find(isPlaced) ?? upcoming[0]
    const day =
      onChosenDay.length || !firstPlaced ? time.day : uconnDay(Date.parse(firstPlaced.startsAt))
    if (day !== time.day) onDay(day)
    const placed = upcoming.filter(
      (group) => uconnDay(Date.parse(group.startsAt)) === day && isPlaced(group),
    )
    if (placed.length && !placed.some((group) => group.floor === levelCode))
      setLevelCode(placed[0].floor ?? levelCode)
  }, [loading, location, buildingGroups, time.day, onDay, levelCode, positionRun])

  useEffect(() => {
    const group = result.groups.find((entry) => entry.id === pendingJump.current)
    if (!group) return
    pendingJump.current = ''
    if (group.location !== location) {
      const groupPlan = floorPlanFor(group.location)
      if (!groupPlan) return
      setLocation(groupPlan.location)
    }
    if (group.floor) setLevelCode(group.floor)
    jumpTo(group)
  }, [result.groups, jumpTo, location])

  async function loadSamples() {
    await result.loadSamples()
    setPositionRun((run) => run + 1)
  }

  function switchBuilding(next: FloorPlan) {
    setLocation(next.location)
    setLevelCode(next.defaultLevel)
    setSelectedId('')
    setDraft(null)
  }

  function drop(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) {
      setKeyboardNote(true)
      return
    }
    const box = event.currentTarget.getBoundingClientRect()
    if (!box.width || !box.height) return
    const x = Math.round(((event.clientX - box.left) / box.width) * 1000) / 10
    const y = Math.round(((event.clientY - box.top) / box.height) * 1000) / 10
    const spot = placePin(plan.location, level.code, x, y)
    if ('outside' in spot.check) return
    setSelectedId('')
    setKeyboardNote(false)
    setDraft(spot)
  }

  function closeDraft(event: KeyboardEvent) {
    if (event.key === 'Escape' && draft) {
      event.stopPropagation()
      event.preventDefault()
      setDraft(null)
    }
  }

  const countOn = (code: string) => shown.filter((group) => group.floor === code).length

  return (
    <>
      <div className="hh-page-intro hh-indoor-intro">
        <a href="#/map">&larr; Campus map</a>
        <h1>Inside {plan.location}</h1>
        <p>
          See where groups meet, floor by floor. Pins show every group left on the chosen day. Click
          an open spot on the plan to start a group there.
        </p>
      </div>
      <div className="hh-building-switch" role="group" aria-label="Building">
        {FLOOR_PLANS.map((option) => {
          const count = result.groups.filter(
            (group) =>
              group.location === option.location &&
              uconnDay(Date.parse(group.startsAt)) === time.day &&
              Date.parse(group.endsAt) > time.at,
          ).length
          return (
            <button
              type="button"
              key={option.location}
              aria-pressed={option.location === plan.location}
              onClick={() => switchBuilding(option)}
            >
              <strong>{option.label}</strong>
              <span className="hh-switch-count">
                {count} {count === 1 ? 'group' : 'groups'} this day
              </span>
            </button>
          )
        })}
      </div>
      <MapTimeBar
        groups={buildingGroups}
        {...time.bar}
        hint="The plan shows every group left on this day. Solid pins are meeting at this time, and dashed pins start later."
        onDay={(day) => {
          time.bar.onDay(day)
          setSelectedId('')
        }}
      />
      <div className="hh-indoor-layout">
        <aside className="hh-indoor-side">
          <div
            className="hh-level-list"
            role="group"
            aria-label={`${plan.levelWord}s of ${plan.location}`}
          >
            {plan.levels.map((option) => {
              const count = countOn(option.code)
              return (
                <button
                  type="button"
                  key={option.code}
                  aria-pressed={option.code === level.code}
                  aria-label={`${levelName(plan, option.code)}, ${option.name}, ${count} ${count === 1 ? 'group' : 'groups'}`}
                  onClick={() => {
                    setLevelCode(option.code)
                    setDraft(null)
                    setSelectedId('')
                  }}
                >
                  <span className="hh-level-code">{option.code}</span>
                  <span className="hh-level-name">{option.name}</span>
                  <span className={`hh-level-count ${count ? 'has-groups' : ''}`}>{count}</span>
                </button>
              )
            })}
          </div>
          {selected ? (
            <section className="hh-indoor-card" aria-label="Selected group">
              <DiscoveryGroupCard
                group={selected}
                pendingGroupId={result.pendingGroupId}
                onChange={result.changeMembership}
                expanded
                onRefresh={() => result.refresh(true)}
              />
            </section>
          ) : (
            <div className="hh-indoor-hint">
              {pinned.length ? (
                <strong>Pick a marker to see the group.</strong>
              ) : (
                <strong>
                  No groups on {levelName(plan, level.code)}
                  {shown.some(isPlaced) ? ' this day. Other floors have some.' : ' this day.'}
                </strong>
              )}
              <span>Or click a table to start your own.</span>
              {import.meta.env.DEV && !buildingGroups.some(isPlaced) && (
                <button
                  type="button"
                  className="hh-button hh-button-secondary"
                  disabled={result.pendingGroupId === 'load-samples'}
                  onClick={() => {
                    void loadSamples()
                  }}
                >
                  {result.pendingGroupId === 'load-samples'
                    ? 'Loading samples…'
                    : 'Load sample groups'}
                </button>
              )}
            </div>
          )}
          {result.notice && <p className="hh-hint">{result.notice.message}</p>}
          {result.error && <p className="hh-field-error">{result.error}</p>}
          {elsewhere.length > 0 && (
            <section className="hh-indoor-elsewhere" aria-labelledby="indoor-elsewhere-heading">
              <h2 id="indoor-elsewhere-heading">Not placed on the plan</h2>
              {elsewhere.map((group) => (
                <button
                  type="button"
                  key={group.id}
                  aria-pressed={group.id === selectedId}
                  onClick={() => setSelectedId(group.id)}
                >
                  <strong>{group.title}</strong>
                  <span>
                    {group.roomSpot || 'Somewhere in the building'} / {group.availableSpots} open
                  </span>
                </button>
              ))}
            </section>
          )}
        </aside>
        <section className="hh-plan-card" aria-labelledby="plan-title">
          <div className="hh-plan-head">
            <h2 id="plan-title">
              {levelName(plan, level.code)} · {level.name.replace('Plaza: ', '')}
            </h2>
            <span>{plan.orientation}</span>
          </div>
          <PlanViewport
            key={`${plan.location}-${level.code}`}
            aspect={plan.aspect}
            insetX={plan.insetX}
            insetY={plan.insetY}
            maxZoom={plan.maxZoom}
            label={`${levelName(plan, level.code)} floor plan`}
            onKeyDown={closeDraft}
          >
            <PlanAreas location={plan.location} level={level} />
            <button
              type="button"
              className="hh-plan-drop"
              aria-label={`Start a group at a table or in open seating on ${levelName(plan, level.code)}`}
              onClick={drop}
            />
            {pinned.map((group) => (
              <PlanPin
                key={group.id}
                group={group}
                at={time.at}
                selected={group.id === selectedId}
                onPick={() => {
                  setDraft(null)
                  setSelectedId(group.id === selectedId ? '' : group.id)
                }}
              />
            ))}
            {draft && (
              <span
                className={`hh-plan-draft ${draft.check.ok ? 'is-ok' : 'is-blocked'}`}
                style={{ left: `${draft.x}%`, top: `${draft.y}%` }}
                aria-hidden="true"
              >
                <span className="hh-draft-pin">{draft.check.ok ? '+' : 'x'}</span>
              </span>
            )}
          </PlanViewport>
          {/* The details sit under the plan, not beside the pin, so zooming in or a pin near the
              edge never hides them. */}
          {draft && (
            <div
              className={`hh-draft-bar ${draft.check.ok ? 'is-ok' : 'is-blocked'}`}
              role="status"
              onKeyDown={closeDraft}
            >
              <div>
                <strong>{draft.check.ok ? 'New group here' : 'Groups cannot go here'}</strong>
                <span>{draft.check.ok ? draft.check.place : draft.check.reason}</span>
              </div>
              <div>
                {draft.check.ok && (
                  <a
                    className="hh-button"
                    href={createLink(plan, level.code, draft, time.at, time.live)}
                  >
                    Set details
                  </a>
                )}
                <button type="button" className="hh-text-button" onClick={() => setDraft(null)}>
                  Remove
                </button>
              </div>
            </div>
          )}
          {keyboardNote && (
            <p className="hh-plan-note" role="status">
              Clicking the plan needs a mouse or touch. In{' '}
              <a
                href={`#/groups/new?${new URLSearchParams({ location: plan.location, floor: level.code }).toString()}`}
              >
                Create Group
              </a>
              , you can choose a table or open seating on {levelName(plan, level.code)} from a list
              instead.
            </p>
          )}
          <div className="hh-plan-foot">
            <div>
              <ul className="hh-plan-legend">
                {LEGEND.filter(([kind]) =>
                  plan.levels.some((entry) => entry.areas.some((area) => area.kind === kind)),
                ).map(([kind, text]) => (
                  <li key={kind}>
                    <span className={`hh-legend-swatch hh-area-${kind}`} aria-hidden="true" />
                    {text}
                  </li>
                ))}
                <li>
                  <span className="hh-legend-swatch hh-legend-table" aria-hidden="true" />
                  Table (placeholder)
                </li>
              </ul>
              <p className="hh-hint">
                {plan.note} Table positions, numbers, and seats are placeholders. Groups meet at a
                table, or anywhere in open seating.
              </p>
            </div>
            <div className="hh-plan-husky" aria-hidden="true">
              <span className="hh-sleep-z">z</span>
              <span className="hh-sleep-z hh-sleep-z2">z</span>
              <span className="hh-sleep-z hh-sleep-z3">Z</span>
              <img src={sleepingHusky} alt="" />
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
