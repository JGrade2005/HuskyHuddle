import { type MouseEvent, useState } from 'react'
import {
  checkPin,
  findLevel,
  floorPlanFor,
  levelName,
  spotChoices,
} from '../../services/floorPlans'
import type { MarkerType } from '../../types/markerTypes'
import { PlanAreas, PlanMarker } from './FloorPlanDrawing'

export interface SpotChange {
  floor?: string
  pinX?: number
  pinY?: number
  // The named room or study space the pin landed in, used to fill in the spot description.
  area?: string
}

// Picks where a group meets inside a building with a floor plan: a floor, then a pin. The pin can
// be placed by clicking the plan or, without a mouse, by choosing a study space from the list.
export default function FloorSpotPicker({
  location,
  floor,
  pinX,
  pinY,
  markerType,
  disabled,
  error,
  onChange,
}: {
  location: string
  floor?: string
  pinX?: number
  pinY?: number
  markerType: MarkerType
  disabled: boolean
  error?: string
  onChange: (change: SpotChange) => void
}) {
  const [blocked, setBlocked] = useState<{ x: number; y: number; reason: string } | null>(null)
  const plan = floorPlanFor(location)
  if (!plan) return null
  const level = floor ? findLevel(plan, floor) : undefined
  const choices = level ? spotChoices(location, level.code) : []
  const hasPin = Boolean(level) && pinX !== undefined && pinY !== undefined
  const pin = hasPin && level ? checkPin(location, level.code, pinX ?? 0, pinY ?? 0) : undefined
  const chosen = choices.find((choice) => choice.x === pinX && choice.y === pinY)
  const named = (area: string) => (area === 'open floor' || area === 'this area' ? undefined : area)

  function place(x: number, y: number) {
    if (!level) return
    const result = checkPin(location, level.code, x, y)
    if ('outside' in result) return
    if (!result.ok) {
      setBlocked({ x, y, reason: result.reason })
      return
    }
    setBlocked(null)
    onChange({ floor: level.code, pinX: x, pinY: y, area: named(result.area) })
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
    : pin?.ok
      ? `Pinned at ${pin.place}.`
      : level
        ? choices.length
          ? 'Click a spot on the plan or choose a study space.'
          : `${levelName(plan, level.code)} has no public study spaces. Choose another ${plan.levelWord.toLowerCase()}.`
        : `Choose a ${plan.levelWord.toLowerCase()}, then click a spot on its plan.`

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
              <option key={option.code} value={option.code}>
                {levelName(plan, option.code)}: {option.name}
              </option>
            ))}
          </select>
        </div>
        <div className="hh-field">
          <label htmlFor="group-study-space">Study space</label>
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
            <option value="">{hasPin ? 'Spot picked on the plan' : 'Choose a study space'}</option>
            {choices.map((choice) => (
              <option key={choice.label} value={choice.label}>
                {choice.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {level && (
        <div className="hh-plan hh-spot-plan" style={{ aspectRatio: plan.aspect }}>
          <div className="hh-plan-inner" style={{ inset: `${plan.insetY}% ${plan.insetX}%` }}>
            <PlanAreas level={level} />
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
          </div>
        </div>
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
