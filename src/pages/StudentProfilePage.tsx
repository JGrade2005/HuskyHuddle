import { useAuth } from '../auth/AuthContext'
import ProfileCard from '../components/profile/ProfileCard'

export default function StudentProfilePage() {
  const { user } = useAuth()
  if (!user) return null
  return (
    <>
      <div className="hh-page-intro">
        <h1>My profile</h1>
        <p>This is how classmates get to know you in a huddle.</p>
      </div>
      <div className="hh-profile-columns">
        <section className="hh-card hh-details" aria-labelledby="student-details-heading">
          <h2 id="student-details-heading">Student details</h2>
          <dl>
            <div>
              <dt>Display name</dt>
              <dd>{user.displayName}</dd>
            </div>
            <div>
              <dt>Major</dt>
              <dd>{user.major}</dd>
            </div>
            <div>
              <dt>Expected graduation</dt>
              <dd>{user.graduationYear}</dd>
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
        </section>
        <aside className="hh-profile-sidebar">
          <ProfileCard profile={user} />
          <section className="hh-card">
            <h2>Your huddles</h2>
            <p>Find your joined and hosted huddles, including upcoming meetings, in My groups.</p>
            <a href="#/my-groups">Go to My groups</a>
          </section>
        </aside>
      </div>
    </>
  )
}
