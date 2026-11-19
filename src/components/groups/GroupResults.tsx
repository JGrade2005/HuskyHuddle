import type { useGroupResults } from '../../hooks/useGroupResults'
import type { GroupView } from '../../types/groupDiscovery'
import Notice from '../ui/Notice'
import DiscoveryGroupCard from './DiscoveryGroupCard'

export default function GroupResults({
  result,
  mine = false,
  onShowMap,
}: {
  result: ReturnType<typeof useGroupResults>
  mine?: boolean
  onShowMap?: (group: GroupView) => void
}) {
  return (
    <>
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
        <Notice>Loading study groups…</Notice>
      ) : (
        <>
          <p className="hh-hint hh-result-count" role="status">
            {result.groups.length} {result.groups.length === 1 ? 'group' : 'groups'}{' '}
            {mine ? 'in your study pack' : 'found'}
          </p>
          {result.groups.length > 0 ? (
            <div className="hh-group-grid">
              {result.groups.map((group) => (
                <DiscoveryGroupCard
                  key={group.id}
                  group={group}
                  pendingGroupId={result.pendingGroupId}
                  onChange={result.changeMembership}
                  onShowMap={onShowMap}
                />
              ))}
            </div>
          ) : (
            !result.error && (
              <section className="hh-card hh-groups-empty">
                <h2>{mine ? 'Your study pack starts here' : 'No matching groups'}</h2>
                <p>
                  {mine
                    ? 'You have not joined any groups yet. Find one that fits your course and schedule.'
                    : 'Try a different course, location, or date, or clear your filters.'}
                </p>
                {mine && (
                  <a className="hh-button" href="#/discover">
                    Discover groups
                  </a>
                )}
              </section>
            )
          )}
        </>
      )}
    </>
  )
}
