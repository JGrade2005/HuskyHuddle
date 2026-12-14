import { type SubmitEvent, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import ProfileCard from '../components/profile/ProfileCard'
import ProfileGroups from '../components/profile/ProfileGroups'
import Field from '../components/ui/Field'
import Notice from '../components/ui/Notice'
import { navigate, type RoutePath } from '../routing/routes'
import { hasErrors, validateProfileEdits } from '../services/accountValidation'
import { ProfileApiError } from '../services/profiles'
import type { ProfileEdits } from '../types/user'

export default function EditProfilePage({ returnTo }: { returnTo: RoutePath }) {
  const {
    user,
    profile,
    profileDraft,
    profileStatus,
    profileError,
    refreshProfile,
    updateProfile,
  } = useAuth()
  const details = profile ?? profileDraft
  const [draft, setDraft] = useState<ProfileEdits>({
    displayName: details?.displayName ?? '',
    major: details?.major ?? '',
    graduationYear: details?.graduationYear || new Date().getFullYear(),
  })
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileEdits, string>>>({})
  const [feedback, setFeedback] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)

  function edit(field: keyof ProfileEdits, value: string) {
    setDraft((current) => ({
      ...current,
      [field]: field === 'graduationYear' ? Number(value) : value,
    }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback('')
    setSaved(false)
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const validation = validateProfileEdits(draft)
    setErrors(validation)
    setSaved(false)
    if (hasErrors(validation)) {
      setFeedback('Please correct the highlighted fields before saving.')
      requestAnimationFrame(() =>
        form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    setPending(true)
    setFeedback('')
    try {
      await updateProfile(draft)
      // A new student was sent here first, so continue to the page they wanted.
      if (profileStatus === 'missing') {
        navigate(returnTo, true)
        return
      }
      setDraft((current) => ({
        ...current,
        displayName: current.displayName.trim(),
        major: current.major.trim(),
      }))
      setSaved(true)
      setFeedback('Profile saved. Your updated details are ready to use across the app.')
    } catch (error) {
      if (error instanceof ProfileApiError) setErrors(error.fields)
      setFeedback(
        error instanceof Error
          ? error.message
          : 'Could not save. Your changes are still here; please try again.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <div className="hh-page-intro">
        <a href="#/profile">← My profile</a>
        <h1>Edit profile</h1>
        <p>Choose how you appear on groups you host or join.</p>
      </div>
      <div className="hh-profile-columns">
        <form className="hh-card hh-form" onSubmit={submit} noValidate aria-busy={pending}>
          {profileStatus === 'missing' && (
            <Notice>
              Save these details to complete your profile. Your account is already signed in.
            </Notice>
          )}
          {profileStatus === 'unavailable' && (
            <>
              <Notice kind="error">{profileError}</Notice>
              <button
                type="button"
                className="hh-button"
                onClick={() => {
                  void refreshProfile()
                }}
              >
                Retry loading profile
              </button>
            </>
          )}
          {feedback && <Notice kind={saved ? 'success' : 'error'}>{feedback}</Notice>}
          <Field
            id="profile-display-name"
            label="Display name"
            name="displayName"
            autoComplete="nickname"
            required
            maxLength={40}
            disabled={pending}
            value={draft.displayName}
            error={errors.displayName}
            hint="Shown on groups you host or join. Up to 40 characters."
            onChange={(event) => edit('displayName', event.target.value)}
          />
          <div className="hh-form-row">
            <Field
              id="profile-major"
              label="Major"
              name="major"
              required
              maxLength={60}
              disabled={pending}
              value={draft.major}
              error={errors.major}
              onChange={(event) => edit('major', event.target.value)}
            />
            <Field
              id="profile-graduation-year"
              label="Expected graduation year"
              name="graduationYear"
              type="number"
              inputMode="numeric"
              required
              min={new Date().getFullYear()}
              max={new Date().getFullYear() + 10}
              step={1}
              disabled={pending}
              value={draft.graduationYear || ''}
              error={errors.graduationYear}
              onChange={(event) => edit('graduationYear', event.target.value)}
            />
          </div>
          <div className="hh-private-email">
            <strong>Account email</strong>
            <span>{user?.email}</span>
            <p className="hh-hint">
              Only you can see this. Email changes will be handled by authentication later.
            </p>
          </div>
          <div className="hh-actions">
            <button
              className="hh-button"
              type="submit"
              disabled={pending || profileStatus === 'unavailable'}
            >
              {pending ? 'Saving profile…' : 'Save profile'}
            </button>
            <button
              type="button"
              className="hh-text-button"
              disabled={pending}
              onClick={() => navigate('/profile')}
            >
              Cancel
            </button>
          </div>
        </form>
        <aside className="hh-profile-sidebar">
          <ProfileCard profile={draft} />
          {profileStatus !== 'missing' && <ProfileGroups />}
        </aside>
      </div>
    </>
  )
}
