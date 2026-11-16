import { DEMO_STUDENT } from '../services/studyGroups'
import type { StudyGroup } from '../types/studyGroup'
import MapPinIcon from './MapPinIcon'

interface GroupCardProps {
  group: StudyGroup
  now: number
  onMembershipChange: (id: string) => void
  onCancel: (id: string) => void
  onViewLocation: (location: string) => void
  profileName: string
}

export default function GroupCard({
  group,
  now,
  onMembershipChange,
  onCancel,
  onViewLocation,
  profileName,
}: GroupCardProps) {
  const joined = group.memberIds.includes(DEMO_STUDENT.id)
  const organizer = group.organizerId === DEMO_STUDENT.id
  const spots = group.capacity - group.memberIds.length
  const started = Date.parse(group.startsAt) <= now
  const ended = Date.parse(group.endsAt) <= now

  function cancel() {
    if (window.confirm(`Cancel "${group.title}"? This removes the group from this browser.`))
      onCancel(group.id)
  }

  return (
    <article className="group-card" aria-labelledby={`group-${group.id}`}>
      <div className="card-heading">
        <span className="badge">{group.course}</span>
        {joined && <span className="membership">{organizer ? 'Organizing' : 'Joined'}</span>}
      </div>
      <h3 id={`group-${group.id}`}>{group.title}</h3>
      <p className="description">{group.description}</p>
      <dl>
        <div>
          <dt>Where</dt>
          <dd>
            <button
              type="button"
              className="location-link"
              onClick={() => onViewLocation(group.location)}
              aria-label={`View ${group.location} on the map`}
            >
              <MapPinIcon />
              {group.location}
            </button>
          </dd>
        </div>
        <div>
          <dt>When</dt>
          <dd>
            <time dateTime={group.startsAt}>
              {new Date(group.startsAt).toLocaleString([], {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>{' '}
            to{' '}
            <time dateTime={group.endsAt}>
              {new Date(group.endsAt).toLocaleString([], {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
          </dd>
        </div>
        <div>
          <dt>Organizer</dt>
          <dd>{organizer ? profileName : group.organizerName}</dd>
        </div>
        <div>
          <dt>Capacity</dt>
          <dd>
            {group.memberIds.length}/{group.capacity} members,{' '}
            {spots === 0 ? 'full' : `${spots} ${spots === 1 ? 'spot' : 'spots'} left`}
          </dd>
        </div>
      </dl>
      <div className="card-footer">
        <span className="muted">
          {ended ? 'Meeting ended' : started ? 'Meeting started' : 'Upcoming'}
        </span>
        {organizer ? (
          <button type="button" className="button secondary" onClick={cancel}>
            Cancel group
          </button>
        ) : (
          <button
            type="button"
            className={`button ${joined ? 'secondary' : ''}`}
            disabled={started || (!joined && spots === 0)}
            onClick={() => onMembershipChange(group.id)}
          >
            {started
              ? 'Closed'
              : joined
                ? 'Leave group'
                : spots === 0
                  ? 'Group full'
                  : 'Join group'}
          </button>
        )}
      </div>
    </article>
  )
}
