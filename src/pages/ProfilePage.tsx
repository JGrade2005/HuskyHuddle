import type { SubmitEvent } from 'react'
import { useState } from 'react'
import { validateProfile } from '../services/demoProfile'
import type { StudentProfile } from '../types/profile'
import { ACADEMIC_YEARS } from '../types/profile'

interface ProfilePageProps {
  profile: StudentProfile
  onSave: (profile: StudentProfile) => void
  groupCount: number
}

export default function ProfilePage({ profile, onSave, groupCount }: ProfilePageProps) {
  const [draft, setDraft] = useState(profile)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const error = validateProfile(draft)
    setError(error ?? '')
    if (error) {
      setMessage('')
      return
    }
    onSave({ ...draft, name: draft.name.trim(), major: draft.major.trim(), bio: draft.bio.trim() })
    setMessage('Profile updated.')
  }

  return (
    <main className="home profile-layout" id="main">
      <section className="panel profile-summary" aria-labelledby="profile-heading">
        <span className="avatar large" aria-hidden="true">
          {profile.name.charAt(0).toUpperCase()}
        </span>
        <p className="eyebrow">Your study identity</p>
        <h1 id="profile-heading">{profile.name}</h1>
        <p>
          {profile.major} / {profile.year}
        </p>
        <p className="description">
          {profile.bio || 'Add a short introduction for your future study partners.'}
        </p>
        <strong>
          {groupCount} joined or organized {groupCount === 1 ? 'group' : 'groups'}
        </strong>
        <p className="field-hint">
          This is a mock profile saved in this browser, not a verified student account.
        </p>
      </section>
      <section className="panel" aria-labelledby="edit-profile-heading">
        <h2 id="edit-profile-heading">Edit profile</h2>
        <form className="profile-form" onSubmit={submit}>
          <label>
            Name
            <input
              value={draft.name}
              maxLength={60}
              required
              autoComplete="nickname"
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </label>
          <label>
            Major
            <input
              value={draft.major}
              maxLength={80}
              required
              onChange={(event) => setDraft({ ...draft, major: event.target.value })}
            />
          </label>
          <label>
            Academic year
            <select
              value={draft.year}
              onChange={(event) =>
                setDraft({ ...draft, year: event.target.value as StudentProfile['year'] })
              }
            >
              {ACADEMIC_YEARS.map((year) => (
                <option key={year}>{year}</option>
              ))}
            </select>
          </label>
          <label>
            About your study style
            <textarea
              value={draft.bio}
              maxLength={300}
              rows={4}
              onChange={(event) => setDraft({ ...draft, bio: event.target.value })}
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
            Save profile
          </button>
        </form>
      </section>
    </main>
  )
}
