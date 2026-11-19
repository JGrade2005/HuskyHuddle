import type { GroupView } from '../../types/groupDiscovery'

interface MembershipActionProps {
  group: GroupView
  pendingGroupId: string
  onChange: (id: string, action: 'join' | 'leave') => Promise<void>
}

export default function MembershipAction({
  group,
  pendingGroupId,
  onChange,
}: MembershipActionProps) {
  if (group.status !== 'upcoming')
    return (
      <span className="hh-group-status">
        {group.status === 'cancelled' ? 'Cancelled' : 'Expired'} / membership closed
      </span>
    )
  if (group.viewer.isOrganizer)
    return <span className="hh-group-status">Organizing / host membership</span>
  const joined = group.viewer.isMember
  const full = group.availableSpots === 0
  return (
    <button
      type="button"
      className={`hh-button ${joined ? 'hh-button-secondary' : ''}`}
      disabled={Boolean(pendingGroupId) || (!joined && full)}
      aria-label={`${joined ? 'Leave' : full ? 'Full group:' : 'Join'} ${group.title}`}
      onClick={() => {
        void onChange(group.id, joined ? 'leave' : 'join')
      }}
    >
      {pendingGroupId === group.id
        ? joined
          ? 'Leaving…'
          : 'Joining…'
        : joined
          ? 'Leave group'
          : full
            ? 'Group is full'
            : 'Join group'}
    </button>
  )
}
