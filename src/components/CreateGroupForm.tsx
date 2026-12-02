import { type SubmitEvent, useRef, useState } from 'react'
import { useLocations } from '../hooks/useLocations'
import { formatUConnInput, parseUConnInput } from '../services/groupFormTime'
import { GroupError, validateGroupInput } from '../services/localGroupStore'
import { DEFAULT_MARKER_TYPE, MARKER_DESIGNS, markerTypeOrDefault } from '../types/markerTypes'
import type { GroupFieldErrors, NewStudyGroup, StudyLocation } from '../types/studyGroup'
import CapacityIndicator from './groups/CapacityIndicator'
import { locationLabel } from './groups/GroupLocation'
import { MarkerBadge, MarkerGlyph } from './groups/GroupMarker'
import GroupMeetingTime from './groups/GroupMeetingTime'
import MarkerTypeSelector from './groups/MarkerTypeSelector'
import Field from './ui/Field'
import Notice from './ui/Notice'

interface CreateGroupFormProps {
  onCreate: (input: NewStudyGroup) => string | null | Promise<string | null>
  initialValue?: NewStudyGroup
  editing?: boolean
  minCapacity?: number
  organizerName?: string
}

const blank: NewStudyGroup = {
  markerType: DEFAULT_MARKER_TYPE,
  title: '',
  course: '',
  description: '',
  location: 'Homer Babbidge Library',
  startsAt: '',
  endsAt: '',
  capacity: 4,
}

export default function CreateGroupForm({
  onCreate,
  initialValue = blank,
  editing = false,
  minCapacity = 2,
  organizerName = 'You',
}: CreateGroupFormProps) {
  const [draft, setDraft] = useState({
    ...initialValue,
    markerType: markerTypeOrDefault(initialValue.markerType),
    startsAt: formatUConnInput(initialValue.startsAt),
    endsAt: formatUConnInput(initialValue.endsAt),
  })
  const [errors, setErrors] = useState<GroupFieldErrors>({})
  const [feedback, setFeedback] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)
  const places = useLocations()
  const minimum = Math.max(2, minCapacity)
  // The building is fixed when editing, so the group's own location stays valid even if it is
  // not in the current list. New groups default to the first listed location.
  const locationNames = places.locations.map((place) => place.name)
  if (editing && !locationNames.includes(initialValue.location))
    locationNames.push(initialValue.location)
  const location = (
    editing || locationNames.includes(draft.location)
      ? draft.location
      : (locationNames[0] ?? draft.location)
  ) as StudyLocation
  const locationsBlocked = !editing && (places.loading || Boolean(places.error))
  const input: NewStudyGroup = {
    ...draft,
    location,
    startsAt: editing ? initialValue.startsAt : parseUConnInput(draft.startsAt),
    endsAt: editing ? initialValue.endsAt : parseUConnInput(draft.endsAt),
  }

  function edit(field: keyof NewStudyGroup, value: string) {
    setDraft((current) => ({ ...current, [field]: field === 'capacity' ? Number(value) : value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback('')
    setSaved(false)
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || locationsBlocked) return
    const form = event.currentTarget
    const validation = validateGroupInput(input, locationNames)
    if (editing && input.capacity < minimum)
      validation.capacity = `At least ${minimum} places are needed for current members.`
    setErrors(validation)
    setSaved(false)
    if (Object.keys(validation).length) {
      setFeedback('Please correct the highlighted fields before continuing.')
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    submitting.current = true
    setPending(true)
    setFeedback('')
    try {
      const error = await onCreate(input)
      if (error) {
        setFeedback(error)
        return
      }
      setSaved(true)
      setFeedback(editing ? 'Group updated.' : 'Group created! You are included as the organizer.')
      if (!editing) setDraft({ ...blank, markerType: DEFAULT_MARKER_TYPE })
    } catch (error) {
      if (error instanceof GroupError && error.fields) {
        setErrors(error.fields)
        requestAnimationFrame(() =>
          form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        )
      }
      setFeedback(
        error instanceof Error
          ? error.message
          : 'Could not save your group. Your changes are still here; please try again.',
      )
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <div className="hh-organizer-layout">
      <form
        className={`hh-form hh-group-editor ${editing ? 'hh-card' : ''}`}
        onSubmit={submit}
        noValidate
        aria-busy={pending}
      >
        {feedback && <Notice kind={saved ? 'success' : 'error'}>{feedback}</Notice>}
        <MarkerTypeSelector
          value={draft.markerType}
          onChange={(type) => edit('markerType', type)}
          disabled={pending}
          error={errors.markerType}
        />
        <fieldset className="hh-editor-section">
          <legend>What</legend>
          <div className="hh-form-row">
            <Field
              id="group-title"
              name="title"
              label="Group title"
              required
              maxLength={80}
              value={draft.title}
              disabled={pending}
              error={errors.title}
              placeholder="e.g. Data structures review"
              onChange={(event) => edit('title', event.target.value)}
            />
            <Field
              id="group-course"
              name="course"
              label="Course code or subject"
              required
              maxLength={40}
              value={draft.course}
              disabled={pending}
              error={errors.course}
              placeholder="e.g. CSE 2050"
              onChange={(event) => edit('course', event.target.value)}
            />
          </div>
        </fieldset>
        <fieldset className="hh-editor-section">
          <legend>Where</legend>
          <div className="hh-field">
            <label htmlFor="group-meeting-location">Campus building</label>
            <select
              id="group-meeting-location"
              name="location"
              required
              value={location}
              disabled={pending || editing || locationsBlocked}
              aria-invalid={Boolean(errors.location)}
              aria-describedby={errors.location ? 'group-meeting-location-error' : undefined}
              onChange={(event) => edit('location', event.target.value as StudyLocation)}
            >
              {places.loading && !editing ? (
                <option value="">Loading locations…</option>
              ) : (
                locationNames.map((name) => (
                  <option key={name} value={name}>
                    {locationLabel(name)}
                  </option>
                ))
              )}
            </select>
            {errors.location && (
              <p className="hh-field-error" id="group-meeting-location-error">
                {errors.location}
              </p>
            )}
            {places.error && !editing && (
              <Notice kind="error">
                {places.error}{' '}
                <button
                  type="button"
                  className="hh-text-button"
                  onClick={() => void places.retry()}
                >
                  Retry
                </button>
              </Notice>
            )}
          </div>
        </fieldset>
        <fieldset className="hh-editor-section">
          <legend>When</legend>
          <div className="hh-form-row">
            <Field
              id="group-starts-at"
              name="startsAt"
              type="datetime-local"
              label="Starts (UConn time)"
              required
              value={draft.startsAt}
              disabled={pending || editing}
              error={errors.startsAt}
              onChange={(event) => edit('startsAt', event.target.value)}
            />
            <Field
              id="group-ends-at"
              name="endsAt"
              type="datetime-local"
              label="Ends (UConn time)"
              required
              value={draft.endsAt}
              disabled={pending || editing}
              error={errors.endsAt}
              onChange={(event) => edit('endsAt', event.target.value)}
            />
          </div>
          <p className="hh-hint">
            {editing
              ? 'Meeting day, time, and building stay fixed after creation. Cancel the group if those plans need to change.'
              : 'Enter dates in UConn local time (America/New_York), regardless of your device timezone. Membership closes at the start time.'}
          </p>
        </fieldset>
        <fieldset className="hh-editor-section">
          <legend>Group size</legend>
          <div className="hh-capacity-stepper">
            <button
              type="button"
              aria-label="Decrease group capacity"
              disabled={pending || draft.capacity <= minimum}
              onClick={() => edit('capacity', String(Math.max(minimum, draft.capacity - 1)))}
            >
              -
            </button>
            <Field
              id="group-capacity"
              name="capacity"
              type="number"
              label="Total capacity (including you)"
              inputMode="numeric"
              required
              min={minimum}
              max={50}
              step={1}
              value={draft.capacity || ''}
              disabled={pending}
              error={errors.capacity}
              hint={
                editing
                  ? `Capacity cannot drop below the current ${minCapacity} members. Maximum 50.`
                  : 'Between 2 and 50 people. You occupy the first spot.'
              }
              onChange={(event) => edit('capacity', event.target.value)}
            />
            <button
              type="button"
              aria-label="Increase group capacity"
              disabled={pending || draft.capacity >= 50}
              onClick={() => edit('capacity', String(Math.min(50, draft.capacity + 1)))}
            >
              +
            </button>
          </div>
        </fieldset>
        <fieldset className="hh-editor-section">
          <legend>Note for classmates</legend>
          <div className="hh-field">
            <label htmlFor="group-description">Description and study goals (optional)</label>
            <textarea
              id="group-description"
              name="description"
              rows={4}
              maxLength={500}
              value={draft.description}
              disabled={pending}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? 'group-description-error' : undefined}
              placeholder="What will you work on? What should people bring?"
              onChange={(event) => edit('description', event.target.value)}
            />
            {errors.description && (
              <p className="hh-field-error" id="group-description-error">
                {errors.description}
              </p>
            )}
          </div>
        </fieldset>
        <div className="hh-actions hh-editor-submit">
          <button type="submit" className="hh-button" disabled={pending || locationsBlocked}>
            {pending ? 'Saving group…' : editing ? 'Save changes' : 'Create group'}
          </button>
          {!pending && <a href="#/my-groups">Back to my groups</a>}
        </div>
      </form>
      <aside className="hh-organizer-preview" aria-labelledby="group-preview-heading">
        <h2 id="group-preview-heading" className="hh-eyebrow">
          What classmates see
        </h2>
        <div
          className="hh-marker-preview-map"
          role="img"
          aria-label={`${MARKER_DESIGNS[draft.markerType].label} marker preview at ${locationLabel(location)}`}
        >
          <div className="hh-preview-building">{locationLabel(location)}</div>
          <MarkerGlyph type={draft.markerType} />
          <span className="hh-preview-tag">
            {Math.max(0, (draft.capacity || 0) - (editing ? minCapacity : 1))}
          </span>
        </div>
        <div className="hh-card hh-group-preview">
          <MarkerBadge type={draft.markerType} />
          <span className="hh-status-label">{draft.course.trim() || 'Course or subject'}</span>
          <h3>{draft.title.trim() || 'Your study group'}</h3>
          <dl>
            <div>
              <dt>When</dt>
              <dd>
                {input.startsAt && input.endsAt ? (
                  <GroupMeetingTime startsAt={input.startsAt} endsAt={input.endsAt} />
                ) : (
                  'Choose a meeting time'
                )}
              </dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>{locationLabel(location)}</dd>
            </div>
            <div>
              <dt>Host</dt>
              <dd>{organizerName}</dd>
            </div>
          </dl>
          <p className="hh-group-description">
            {draft.description.trim() || 'Add an optional note for your study partners.'}
          </p>
          <CapacityIndicator
            markerType={draft.markerType}
            memberCount={editing ? minCapacity : 1}
            capacity={Math.min(50, Math.max(editing ? minCapacity : 2, draft.capacity || 2))}
          />
          <span className="hh-preview-action">Group card preview</span>
        </div>
        <p className="hh-hint">
          Upcoming groups appear in Discover. Your email is not shown to classmates.
        </p>
      </aside>
    </div>
  )
}
