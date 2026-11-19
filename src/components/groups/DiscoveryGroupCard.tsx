import type { GroupView } from '../../types/groupDiscovery'
import GroupLocation from './GroupLocation'
import GroupMeetingTime from './GroupMeetingTime'
import MembershipAction from './MembershipAction'

interface DiscoveryGroupCardProps {
  group: GroupView
  pendingGroupId: string
  onChange: (id: string, action: 'join' | 'leave') => Promise<void>
}

export default function DiscoveryGroupCard({
  group,
  pendingGroupId,
  onChange,
}: DiscoveryGroupCardProps) {
  return (
    <article className="hh-card hh-discovery-card" aria-labelledby={`group-title-${group.id}`}>
      <div className="hh-group-card-top">
        <span className="hh-status-label">{group.course}</span>
        {group.viewer.isMember && (
          <span className="hh-joined-label">{group.viewer.isOrganizer ? 'Hosting' : 'Joined'}</span>
        )}
      </div>
      <h2 id={`group-title-${group.id}`}>
        <a href={`#/groups/${encodeURIComponent(group.id)}`}>{group.title}</a>
      </h2>
      {group.courseName && <p className="hh-hint">{group.courseName}</p>}
      <GroupLocation location={group.location} />
      <p className="hh-group-time">
        <GroupMeetingTime startsAt={group.startsAt} endsAt={group.endsAt} />
      </p>
      <p className="hh-group-count">
        <strong>
          {group.memberCount} / {group.capacity}
        </strong>{' '}
        members{' '}
        <span>
          {group.availableSpots} {group.availableSpots === 1 ? 'spot' : 'spots'} available
        </span>
      </p>
      <div className="hh-group-card-actions">
        <a className="hh-group-details-link" href={`#/groups/${encodeURIComponent(group.id)}`}>
          View details<span className="hh-visually-hidden"> for {group.title}</span>
        </a>
        <MembershipAction group={group} pendingGroupId={pendingGroupId} onChange={onChange} />
      </div>
    </article>
  )
}
