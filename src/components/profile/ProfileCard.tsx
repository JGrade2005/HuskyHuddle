import type { ProfileEdits } from '../../types/user'

export default function ProfileCard({ profile }: { profile: ProfileEdits }) {
  const initials =
    profile.displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join('')
      .toUpperCase() || '?'
  return (
    <section aria-labelledby="profile-preview-heading" className="hh-profile-preview">
      <h2 id="profile-preview-heading" className="hh-eyebrow">
        How classmates see you
      </h2>
      <div className="hh-card hh-profile-card">
        <span className="hh-avatar" aria-hidden="true">
          {initials}
        </span>
        <div>
          <strong>{profile.displayName.trim() || 'Your name'}</strong>
          <p>
            {profile.major.trim() || 'Major not set'} / Class of {profile.graduationYear || '…'}
          </p>
        </div>
      </div>
      <p className="hh-hint">
        Your email is private. Only your display name, major, and graduation year belong in public
        group views.
      </p>
    </section>
  )
}
