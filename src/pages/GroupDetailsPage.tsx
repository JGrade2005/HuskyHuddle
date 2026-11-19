import GroupLocation from '../components/groups/GroupLocation'
import GroupMeetingTime from '../components/groups/GroupMeetingTime'
import MembershipAction from '../components/groups/MembershipAction'
import Notice from '../components/ui/Notice'
import { useGroupResults } from '../hooks/useGroupResults'

export default function GroupDetailsPage({ groupId }: { groupId: string }) {
  const result = useGroupResults('details', undefined, groupId)
  const group = result.groups[0]
  return (
    <>
      <div className="hh-page-intro">
        <a href="#/discover">← Discover groups</a>
        <h1>Group details</h1>
      </div>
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
                <span className="hh-status-label">{group.course}</span>
                <span className="hh-group-status">
                  {group.status === 'upcoming'
                    ? 'Upcoming'
                    : group.status === 'cancelled'
                      ? 'Cancelled'
                      : 'Expired'}
                </span>
              </div>
              <h2 id="group-detail-title">{group.title}</h2>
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
            </article>
            <aside className="hh-card hh-membership-panel" aria-labelledby="membership-heading">
              <h2 id="membership-heading">Your place in the pack</h2>
              <p className={group.viewer.isMember ? 'hh-joined-label' : ''}>
                {group.viewer.isOrganizer
                  ? 'You organize this group.'
                  : group.viewer.isMember
                    ? 'You are in this group.'
                    : 'You have not joined this group.'}
              </p>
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
              {group.viewer.isOrganizer && (
                <p className="hh-hint">
                  Organizer management is a separate feature. Organizers cannot leave through the
                  member action.
                </p>
              )}
              {group.members && (
                <section aria-labelledby="roster-heading">
                  <h3 id="roster-heading">In this group</h3>
                  <p className="hh-member-roster">
                    {group.members
                      .map(
                        (member) =>
                          `${member.displayName}${member.isOrganizer ? ' (organizer)' : ''}`,
                      )
                      .join(', ')}
                  </p>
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
