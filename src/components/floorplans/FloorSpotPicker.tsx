import { type MouseEvent, useState } from 'react'
import { useGroupResults } from '../../hooks/useGroupResults'
import {
  type FloorLevel,
  findLevel,
  floorPlanFor,
  hasOpenSeating,
  levelName,
  openSpots,
  placePin,
  planTables,
  TABLE_TAKEN,
  takenTables,
} from '../../services/floorPlans'
import type { MarkerType } from '../../types/markerTypes'
import { PlanAreas, PlanMarker } from './FloorPlanDrawing'
import PlanViewport from './PlanViewport'

export interface SpotChange {
  floor?: string
  pinX?: number
  pinY?: number
  // The named room or study space the pin landed in, used to fill in the spot description.
  area?: string
}

// Picks where a group meets inside a building with a floor plan: a floor, then a pin. The pin can
// be placed by clicking a table or anywhere in open seating or, without a mouse, by choosing a
// table or an open seating area from the list.
export default function FloorSpotPicker({
  location,
  floor,
  pinX,
  pinY,
  markerType,
  startsAt,
  endsAt,
  disabled,
  error,
  onChange,
}: {
  location: string
  floor?: string
  pinX?: number
  pinY?: number
  markerType: MarkerType
  startsAt: string
  endsAt: string
  disabled: boolean
  error?: string
  onChange: (change: SpotChange) => void
}) {
  const [blocked, setBlocked] = useState<{ x: number; y: number; reason: string } | null>(null)
  // The server has the final say: it also counts meetings already in progress.
  const { groups } = useGroupResults('discover')
  const plan = floorPlanFor(location)
  if (!plan) return null
  const level = floor ? findLevel(plan, floor) : undefined
  const tables = level ? planTables(location, level.code) : []
  const hasPin = Boolean(level) && pinX !== undefined && pinY !== undefined
  const pin = hasPin && level ? placePin(location, level.code, pinX ?? 0, pinY ?? 0) : undefined
  const taken = level
    ? takenTables(groups, location, level.code, startsAt, endsAt)
    : new Set<string>()
  const open = level ? openSpots(location, level.code) : []
  // Open seating first: a pin there never needs a free table.
  const choices = [
    ...open.map(({ name, x, y }) => ({
      label: `${name}: anywhere (open seating)`,
      name,
      x,
      y,
      taken: false,
    })),
    ...tables.map(({ code, spot, x, y }) => ({
      label: spot,
      name: '',
      x,
      y,
      taken: taken.has(code),
    })),
  ]
  // A pin anywhere in open seating counts as choosing that area in the list.
  const openArea = pin?.check.ok && pin.check.open ? pin.check.area : undefined
  const chosen =
    choices.find((choice) => choice.x === pinX && choice.y === pinY) ??
    choices.find((choice) => openArea && choice.name === openArea)
  const usable = (option: FloorLevel) =>
    planTables(location, option.code).length > 0 || hasOpenSeating(option)

  function place(x: number, y: number) {
    if (!level) return
    const spot = placePin(location, level.code, x, y)
    if (spot.table && taken.has(spot.table.code)) {
      setBlocked({ x: spot.x, y: spot.y, reason: TABLE_TAKEN })
      return
    }
    const result = spot.check
    if ('outside' in result) return
    if (!result.ok) {
      setBlocked({ x, y, reason: result.reason })
      return
    }
    setBlocked(null)
    onChange({ floor: level.code, pinX: spot.x, pinY: spot.y, area: result.area })
  }

  function click(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) return
    const box = event.currentTarget.getBoundingClientRect()
    if (!box.width || !box.height) return
    place(
      Math.round(((event.clientX - box.left) / box.width) * 1000) / 10,
      Math.round(((event.clientY - box.top) / box.height) * 1000) / 10,
    )
  }

  const status = blocked
    ? `${blocked.reason} The pin stays where it was.`
    : pin?.check.ok
      ? pin.table && taken.has(pin.table.code)
        ? TABLE_TAKEN
        : `Pinned at ${pin.check.place}.`
      : level
        ? open.length
          ? 'Click anywhere in the green open seating, or a table, or choose from the list. Tables are placeholders.'
          : choices.length
            ? 'Click a table on the plan or choose one from the list. Tables are placeholders.'
            : `${levelName(plan, level.code)} has no tables. Choose another ${plan.levelWord.toLowerCase()}.`
        : `Choose a ${plan.levelWord.toLowerCase()}, then click a table or open seating on its plan.`

  return (
    <div className="hh-spot-picker">
      <div className="hh-form-row">
        <div className="hh-field">
          <label htmlFor="group-floor">{plan.levelWord}</label>
          <select
            id="group-floor"
            name="floor"
            required
            value={floor ?? ''}
            disabled={disabled}
            aria-invalid={Boolean(error) && !level}
            aria-describedby="group-spot-status"
            onChange={(event) => {
              setBlocked(null)
              onChange({ floor: event.target.value || undefined })
            }}
          >
            <option value="">Choose a {plan.levelWord.toLowerCase()}</option>
            {plan.levels.map((option) => (
              <option key={option.code} value={option.code} disabled={!usable(option)}>
                {levelName(plan, option.code)}: {option.name}
                {usable(option) ? '' : ' (no tables)'}
              </option>
            ))}
          </select>
        </div>
        <div className="hh-field">
          <label htmlFor="group-study-space">
            {open.length ? 'Table or open seating' : 'Table'}
          </label>
          <select
            id="group-study-space"
            value={chosen?.label ?? ''}
            disabled={disabled || !choices.length}
            aria-invalid={Boolean(error) && Boolean(level)}
            aria-describedby="group-spot-status"
            onChange={(event) => {
              const choice = choices.find((entry) => entry.label === event.target.value)
              if (choice) place(choice.x, choice.y)
            }}
          >
            <option value="">{open.length ? 'Choose a spot' : 'Choose a table'}</option>

            {choices.map((choice) => (
              <option key={choice.label} value={choice.label} disabled={choice.taken}>
                {choice.label}
                {choice.taken ? ' (taken)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>
      {level && (
        <PlanViewport
          key={`${location}-${level.code}`}
          className="hh-spot-plan"
          aspect={plan.aspect}
          insetX={plan.insetX}
          insetY={plan.insetY}
          maxZoom={plan.maxZoom}
          label={`${levelName(plan, level.code)} floor plan`}
        >
          <PlanAreas location={location} level={level} taken={taken} />
          <button
            type="button"
            className="hh-plan-drop"
            tabIndex={-1}
            aria-hidden="true"
            disabled={disabled}
            onClick={click}
          />
          {hasPin && (
            <span
              className="hh-plan-pin hh-plan-pin-static"
              style={{ left: `${pinX}%`, top: `${pinY}%` }}
              aria-hidden="true"
            >
              <PlanMarker type={markerType} state="is-selected" tag="+" />
            </span>
          )}
          {blocked && (
            <span
              className="hh-plan-draft is-blocked"
              style={{ left: `${blocked.x}%`, top: `${blocked.y}%` }}
              aria-hidden="true"
            >
              <span className="hh-draft-pin">x</span>
            </span>
          )}
        </PlanViewport>
      )}
      <p id="group-spot-status" className="hh-hint hh-spot-status" role="status">
        {status}
      </p>
      {error && (
        <p className="hh-field-error" id="group-floor-error">
          {error}
        </p>
      )}
    </div>
  )
}
