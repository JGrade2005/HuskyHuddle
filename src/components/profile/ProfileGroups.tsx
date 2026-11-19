import { useGroupResults } from '../../hooks/useGroupResults'
import { MarkerBadge, markerStyle } from '../groups/GroupMarker'
import GroupMeetingTime from '../groups/GroupMeetingTime'
import Notice from '../ui/Notice'

export default function ProfileGroups() {
  const result = useGroupResults('mine')
  return (
    <section className="hh-profile-groups">
      <h2>My groups</h2>
      {result.loading && <Notice>Loading your groups…</Notice>}
      {result.error && <Notice kind="error">{result.error}</Notice>}
      {result.groups.slice(0, 4).map((group) => (
        <a
          className={`hh-profile-group hh-record-${group.status}`}
          key={group.id}
          style={markerStyle(group.markerType)}
          href={`#/groups/${encodeURIComponent(group.id)}`}
        >
          <div>
            <MarkerBadge type={group.markerType} />
            <strong>{group.title}</strong>
            <p>
              <GroupMeetingTime startsAt={group.startsAt} endsAt={group.endsAt} compact /> ·{' '}
              {group.location}
            </p>
          </div>
          <span className="hh-state-badge">
            {group.status === 'upcoming'
              ? group.viewer.isOrganizer
                ? 'Hosting'
                : 'Joined'
              : group.status}
          </span>
        </a>
      ))}
      {!result.loading && !result.error && !result.groups.length && (
        <p className="hh-hint">Your joined and hosted groups appear here.</p>
      )}
      <p className="hh-hint">
        Cancelled and expired groups stay here so members can check what happened.
      </p>
      <a href="#/my-groups">View all My groups</a>
    </section>
  )
}
