import { useState } from 'react'
import CancelGroupDialog from '../components/groups/CancelGroupDialog'
import CapacityIndicator from '../components/groups/CapacityIndicator'
import GroupLocation, { GroupSpot } from '../components/groups/GroupLocation'
import { MarkerBadge } from '../components/groups/GroupMarker'
import GroupMeetingTime from '../components/groups/GroupMeetingTime'
import MembershipAction from '../components/groups/MembershipAction'
import Notice from '../components/ui/Notice'
import { useGroupResults } from '../hooks/useGroupResults'

export default function GroupDetailsPage({
  groupId,
  notice = '',
}: {
  groupId: string
  notice?: 'created' | 'updated' | ''
}) {
  const result = useGroupResults('details', undefined, groupId)
  const group = result.groups[0]
  const [cancelledNotice, setCancelledNotice] = useState('')
  return (
    <>
      <div className="hh-page-intro">
        <a href="#/discover">← Discover groups</a>
        <h1>Group details</h1>
      </div>
      {group?.viewer.isOrganizer && notice && group.status === 'upcoming' && (
        <Notice kind="success">
          {notice === 'created'
            ? 'Group created! You are the organizer and occupy the first spot.'
            : 'Group updated. Your study pack sees the saved changes.'}
        </Notice>
      )}
      {cancelledNotice && <Notice kind="success">{cancelledNotice}</Notice>}
      {group?.status === 'cancelled' && (
        <Notice>
          This group was cancelled. It is no longer in Discover, but current members can still view
          its history here.
        </Notice>
      )}
      {result.notice && <Notice kind={result.notice.kind}>{result.notice.message}</Notice>}
      {result.error && (
        <div className="hh-group-error">
          <Notice kind="error">{result.error}</Notice>
          <button
            type="button"
            className="hh-button hh-button-secondary"
            onClick={() => {
              void result.refresh()
            }}
          >
            Try again
          </button>
        </div>
      )}
      {result.loading ? (
        <Notice>Loading group details…</Notice>
      ) : (
        group && (
          <div className="hh-group-detail-layout">
            <article className="hh-card hh-group-detail" aria-labelledby="group-detail-title">
              <div className="hh-group-card-top">
                <MarkerBadge type={group.markerType} />
                <span className="hh-status-label">{group.course}</span>
                <span className="hh-group-status">
                  {group.status === 'upcoming'
                    ? 'Upcoming'
                    : group.status === 'cancelled'
                      ? 'Cancelled'
                      : 'Expired'}
                </span>
              </div>
              <h2 id="group-detail-title" tabIndex={-1}>
                {group.title}
              </h2>
              {group.courseName && <p>{group.courseName}</p>}
              <dl>
                <div>
                  <dt>Meeting</dt>
                  <dd>
                    <GroupMeetingTime startsAt={group.startsAt} endsAt={group.endsAt} />
                  </dd>
                </div>
                <div>
                  <dt>Location</dt>
                  <dd>
                    <GroupLocation location={group.location} />
                    <GroupSpot group={group} />
                  </dd>
                </div>
                <div>
                  <dt>Organizer</dt>
                  <dd>{group.organizer.displayName}</dd>
                </div>
                <div>
                  <dt>Capacity</dt>
                  <dd>
                    {group.memberCount} / {group.capacity} members, {group.availableSpots}{' '}
                    {group.availableSpots === 1 ? 'spot' : 'spots'} available
                  </dd>
                </div>
              </dl>
              <p className="hh-group-description">
                {group.description || 'No additional description provided.'}
              </p>
              <CapacityIndicator
                markerType={group.markerType}
                memberCount={group.memberCount}
                capacity={group.capacity}
              />
              <div className="hh-detail-actions">
                {' '}
                <MembershipAction
                  group={group}
                  pendingGroupId={result.pendingGroupId}
                  onChange={result.changeMembership}
                />
                {group.status === 'upcoming' && !group.viewer.isOrganizer && (
                  <p className="hh-hint">
                    Joining and leaving close at the scheduled start time. Capacity includes the
                    organizer.
                  </p>
                )}
                {group.viewer.isOrganizer && group.status === 'upcoming' && (
                  <div className="hh-organizer-actions">
                    <a className="hh-button" href={`#/groups/${encodeURIComponent(group.id)}/edit`}>
                      Edit group
                    </a>
                    <CancelGroupDialog
                      group={group}
                      onCancelled={async () => {
                        setCancelledNotice(
                          'Group cancelled. It is removed from Discover and retained in members’ My Groups history.',
                        )
                        await result.refresh(true)
                        document.getElementById('group-detail-title')?.focus()
                      }}
                    />
                    <p className="hh-hint">
                      Hosts cannot leave their own group. To step away, cancel it. All members keep
                      access to the cancelled record.
                    </p>
                  </div>
                )}
              </div>
            </article>
            <aside className="hh-card hh-membership-panel" aria-labelledby="membership-heading">
              <h2 id="membership-heading">Who is coming</h2>
              <p className="hh-hint">Only members see this list. Visitors see a count.</p>
              <p className={group.viewer.isMember ? 'hh-joined-label' : ''}>
                {group.viewer.isOrganizer
                  ? 'You organize this group.'
                  : group.viewer.isMember
                    ? 'You are in this group.'
                    : 'You have not joined this group.'}
              </p>
              {group.members && (
                <section aria-labelledby="roster-heading">
                  <h3 id="roster-heading" className="hh-visually-hidden">
                    In this group
                  </h3>
                  <div className="hh-member-roster">
                    {group.members.map((member, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: The privacy-safe roster has names only; these static rows have no per-row state and names may repeat.
                      <div className="hh-roster-person" key={`${member.displayName}-${index}`}>
                        <span className="hh-avatar" aria-hidden="true">
                          {member.displayName
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((word) => word[0])
                            .join('')}
                        </span>
                        <div>
                          <strong>{member.displayName}</strong>
                          {member.isOrganizer && <p className="hh-hint">Organizer</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
              <a href="#/my-groups">Open My groups</a>
            </aside>
          </div>
        )
      )}
    </>
  )
}
