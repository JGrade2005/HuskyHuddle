import { useAuth } from '../auth/AuthContext'
import ProfileCard from '../components/profile/ProfileCard'
import ProfileGroups from '../components/profile/ProfileGroups'
import Notice from '../components/ui/Notice'

export default function StudentProfilePage() {
  const { user, profile, profileDraft, profileStatus, profileError, refreshProfile } = useAuth()
  if (!user) return null
  const details = profile ?? profileDraft
  return (
    <>
      <div className="hh-page-intro">
        <h1>My profile</h1>
        <p>This is how classmates get to know you in a huddle.</p>
      </div>
      <div className="hh-profile-columns">
        <section className="hh-card hh-details" aria-labelledby="student-details-heading">
          <h2 id="student-details-heading">Student details</h2>
          {profileStatus === 'loading' && <Notice>Loading your profile…</Notice>}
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
                Try again
              </button>
            </>
          )}
          {profileStatus === 'missing' && (
            <Notice>
              Complete and save your profile to get started. Your signup details are shown below as
              a draft.
            </Notice>
          )}
          <dl>
            <div>
              <dt>Display name</dt>
              <dd>{details?.displayName || 'Not provided'}</dd>
            </div>
            <div>
              <dt>Major</dt>
              <dd>{details?.major || 'Not provided'}</dd>
            </div>
            <div>
              <dt>Expected graduation</dt>
              <dd>{details?.graduationYear || 'Not provided'}</dd>
            </div>
          </dl>
          <div className="hh-private-email">
            <strong>Account email</strong>
            <span>{user.email}</span>
            <p className="hh-hint">
              Only you can see this. It is never shown on groups or rosters.
            </p>
          </div>
          <a className="hh-button" href="#/profile/edit">
            Edit profile
          </a>
          <p className="hh-hint hh-profile-settings">
            Theme and map style are in <a href="#/settings">Settings</a>.
          </p>
        </section>
        <aside className="hh-profile-sidebar">
          {details && <ProfileCard profile={details} />}
          {profileStatus !== 'missing' && <ProfileGroups />}
        </aside>
      </div>
    </>
  )
}
