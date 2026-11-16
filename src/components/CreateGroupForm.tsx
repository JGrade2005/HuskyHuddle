import type { SubmitEvent } from 'react'
import { useState } from 'react'
import type { NewStudyGroup, StudyLocation } from '../types/studyGroup'
import { STUDY_LOCATIONS } from '../types/studyGroup'

interface CreateGroupFormProps {
  onCreate: (input: NewStudyGroup) => string | null
}

export default function CreateGroupForm({ onCreate }: CreateGroupFormProps) {
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const start = new Date(String(data.get('startsAt')))
    const end = new Date(String(data.get('endsAt')))
    const result = onCreate({
      title: String(data.get('title') ?? ''),
      course: String(data.get('course') ?? ''),
      description: String(data.get('description') ?? ''),
      location: String(data.get('location')) as StudyLocation,
      startsAt: Number.isFinite(start.getTime()) ? start.toISOString() : '',
      endsAt: Number.isFinite(end.getTime()) ? end.toISOString() : '',
      capacity: Number(data.get('capacity')),
    })
    setError(result ?? '')
    setMessage(
      result ? '' : 'Group created! You are included as the organizer. Find it in My groups.',
    )
    if (!result) form.reset()
  }

  return (
    <section className="panel create-panel" aria-labelledby="create-heading">
      <h2 id="create-heading">Start a huddle</h2>
      <p className="muted">Pick a subject, a time, and a place to study together.</p>
      <form onSubmit={submit}>
        <label>
          Group title
          <input name="title" required maxLength={80} placeholder="e.g. Data structures review" />
        </label>
        <label>
          Course or subject
          <input name="course" required maxLength={40} placeholder="e.g. CSE 2050" />
        </label>
        <label>
          Description
          <textarea
            name="description"
            required
            maxLength={500}
            rows={3}
            placeholder="What will your group work on?"
          />
        </label>
        <label>
          Location
          <select name="location" required>
            {STUDY_LOCATIONS.map((location) => (
              <option key={location}>{location}</option>
            ))}
          </select>
        </label>
        <label>
          Starts
          <input type="datetime-local" name="startsAt" required />
        </label>
        <label>
          Ends
          <input type="datetime-local" name="endsAt" required />
        </label>
        <p className="field-hint">Times use your device's local timezone.</p>
        <label>
          Total capacity (including you)
          <input
            type="number"
            name="capacity"
            min={2}
            max={50}
            step={1}
            defaultValue={4}
            required
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="success" role="status">
          {message}
        </p>
        <button className="button" type="submit">
          Create study group
        </button>
      </form>
    </section>
  )
}
