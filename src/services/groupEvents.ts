export const GROUPS_CHANGED_EVENT = 'husky-huddle:groups-changed'

// Notify other mounted views after a successful shared write. Other devices
// continue to refresh on focus and every 30 seconds.
export function notifyGroupsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(GROUPS_CHANGED_EVENT))
}
