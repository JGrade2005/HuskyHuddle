import type { GroupView } from '../../types/groupDiscovery'
import CancelGroupDialog from './CancelGroupDialog'
import CapacityIndicator from './CapacityIndicator'
import GroupLocation, { GroupSpot } from './GroupLocation'
import { MarkerBadge, MarkerGlyph } from './GroupMarker'
import GroupMeetingTime from './GroupMeetingTime'
import MembershipAction from './MembershipAction'

interface DiscoveryGroupCardProps {
  group: GroupView
  pendingGroupId: string
  onChange: (id: string, action: 'join' | 'leave') => Promise<void>
  expanded?: boolean
  onShowMap?: (group: GroupView) => void
  onRefresh?: () => Promise<void>
}

export default function DiscoveryGroupCard({
  group,
  pendingGroupId,
  onChange,
  expanded = false,
  onShowMap,
  onRefresh,
}: DiscoveryGroupCardProps) {
  return (
    <article
      className={`hh-card hh-discovery-card ${expanded ? 'hh-expanded-card' : ''} hh-record-${group.status}`}
      aria-labelledby={`group-title-${expanded ? 'map-' : ''}${group.id}`}
    >
      <div className="hh-row-marker">
        <MarkerGlyph type={group.markerType} />
      </div>
      <div className="hh-row-content">
        <div className="hh-group-card-top">
          <MarkerBadge type={group.markerType} />
          <span className="hh-status-label">{group.course}</span>
          <span className="hh-state-badge">
            {group.status === 'upcoming'
              ? group.availableSpots
                ? 'Upcoming'
                : 'Full'
              : group.status}
          </span>
          {group.viewer.isMember && (
            <span className="hh-joined-label">
              {group.viewer.isOrganizer ? 'Hosting' : 'Joined'}
            </span>
          )}
        </div>
        <h2 id={`group-title-${expanded ? 'map-' : ''}${group.id}`}>
          <a href={`#/groups/${encodeURIComponent(group.id)}`}>{group.title}</a>
        </h2>
        {expanded && group.courseName && <p className="hh-hint">{group.courseName}</p>}
        {!expanded && (
          <>
            <GroupLocation location={group.location} />
            <p className="hh-group-time">
              <GroupMeetingTime
                startsAt={group.startsAt}
                endsAt={group.endsAt}
                compact={!expanded}
              />
            </p>
          </>
        )}
        {expanded && (
          <>
            <dl className="hh-map-card-info">
              <div className="hh-map-card-row">
                <dt>When</dt>
                <dd>
                  <GroupMeetingTime startsAt={group.startsAt} endsAt={group.endsAt} compact />
                </dd>
              </div>
              <div className="hh-map-card-row">
                <dt>Where</dt>
                <dd>
                  <GroupLocation location={group.location} />
                  <GroupSpot group={group} />
                </dd>
              </div>
              <div className="hh-map-card-row">
                <dt>Host</dt>
                <dd>{group.organizer.displayName}</dd>
              </div>
            </dl>
            <p className="hh-group-description">
              {group.description || 'No additional description provided.'}
            </p>
            {group.members && (
              <p className="hh-hint">
                In this group: {group.members.map((member) => member.displayName).join(', ')}
              </p>
            )}
          </>
        )}
      </div>
      <div className="hh-row-capacity">
        <CapacityIndicator
          markerType={group.markerType}
          memberCount={group.memberCount}
          capacity={group.capacity}
        />
        <span className="hh-hint">
          {group.availableSpots} {group.availableSpots === 1 ? 'spot' : 'spots'} left
        </span>
      </div>
      <div className="hh-group-card-actions">
        <a className="hh-group-details-link" href={`#/groups/${encodeURIComponent(group.id)}`}>
          View details<span className="hh-visually-hidden"> for {group.title}</span>
        </a>
        {expanded && group.viewer.isOrganizer && group.status === 'upcoming' ? (
          <>
            <a className="hh-button" href={`#/groups/${encodeURIComponent(group.id)}/edit`}>
              Edit group
            </a>
            {onRefresh && <CancelGroupDialog group={group} onCancelled={onRefresh} />}
          </>
        ) : (
          <MembershipAction group={group} pendingGroupId={pendingGroupId} onChange={onChange} />
        )}
        {group.status === 'upcoming' &&
          !expanded &&
          (onShowMap ? (
            <button type="button" className="hh-view-map" onClick={() => onShowMap(group)}>
              View on map<span className="hh-visually-hidden"> for {group.title}</span>
            </button>
          ) : (
            <a
              className="hh-view-map"
              href={`#/map?location=${encodeURIComponent(group.location)}&group=${encodeURIComponent(group.id)}`}
            >
              View on map<span className="hh-visually-hidden"> for {group.title}</span>
            </a>
          ))}
      </div>
    </article>
  )
}
