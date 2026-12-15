import { useAuth } from '../auth/AuthContext'
import CreateGroupForm from '../components/CreateGroupForm'
import Notice from '../components/ui/Notice'
import { useGroupResults } from '../hooks/useGroupResults'
import { navigate } from '../routing/routes'
import { findLevel, floorPlanFor, placePin } from '../services/floorPlans'
import { groupService } from '../services/groupDiscovery'
import { parseUConnInput } from '../services/groupFormTime'
import { type NewStudyGroup, STUDY_LOCATIONS } from '../types/studyGroup'

// The floor plan page links here with a building, floor, spot, pin, and sometimes a start time.
// Anything that does not check out is dropped, so a hand-edited link only fills in what is valid.
function prefillFromLink(): Partial<NewStudyGroup> | undefined {
  const params = new URLSearchParams(window.location.hash.split('?')[1])
  const location = STUDY_LOCATIONS.find((entry) => entry === params.get('location'))
  if (!location) return undefined
  const value: Partial<NewStudyGroup> = { location }
  const plan = floorPlanFor(location)
  const floor = params.get('floor') ?? ''
  if (plan && findLevel(plan, floor)) {
    value.floor = floor
    const x = Number(params.get('x'))
    const y = Number(params.get('y'))
    if (params.has('x') && params.has('y') && placePin(location, floor, x, y).check.ok) {
      value.pinX = x
      value.pinY = y
    }
  }
  const spot = params.get('spot')?.trim().slice(0, 80)
  if (spot) value.roomSpot = spot
  const start = parseUConnInput(params.get('start') ?? '')
  if (start && Date.parse(start) > Date.now()) {
    value.startsAt = start
    value.endsAt = new Date(Date.parse(start) + 90 * 60 * 1000).toISOString()
  }
  return value
}

async function saveGroup(input: NewStudyGroup, groupId = '') {
  const sourceRoute = window.location.hash
  const result = groupId
    ? await groupService.updateGroup(groupId, {
        title: input.title,
        markerType: input.markerType,
        course: input.course,
        description: input.description,
        capacity: input.capacity,
      })
    : await groupService.createGroup(input)
  if (window.location.hash === sourceRoute)
    navigate(`/groups/${encodeURIComponent(result.id)}?notice=${groupId ? 'updated' : 'created'}`)
  return null
}

function EditGroupForm({ groupId }: { groupId: string }) {
  const { user } = useAuth()
  const result = useGroupResults('edit', undefined, groupId)
  const group = result.groups[0]
  if (result.loading) return <Notice>Loading organizer tools…</Notice>
  if (result.error)
    return (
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
        <a href="#/my-groups">Back to My groups</a>
      </div>
    )
  return (
    group && (
      <CreateGroupForm
        key={groupId}
        onCreate={(input) => saveGroup(input, groupId)}
        initialValue={group}
        editing
        minCapacity={group.memberCount}
        organizerName={user?.displayName}
      />
    )
  )
}

export default function GroupEditorPage({ groupId = '' }: { groupId?: string }) {
  const { user } = useAuth()
  const editing = Boolean(groupId)
  return (
    <>
      <div className="hh-page-intro">
        <a href={editing ? `#/groups/${encodeURIComponent(groupId)}` : '#/discover'}>
          {editing ? '← Group details' : '← Discover groups'}
        </a>
        <h1>{editing ? 'Edit your group' : 'Create Group'}</h1>
        <p>
          {editing
            ? 'Update the details your study pack sees.'
            : 'Tell classmates what you are studying and where to find you.'}
        </p>
      </div>
      {editing ? (
        <EditGroupForm groupId={groupId} />
      ) : (
        <CreateGroupForm
          onCreate={(input) => saveGroup(input)}
          initialValue={prefillFromLink()}
          organizerName={user?.displayName}
        />
      )}
    </>
  )
}
