import { useAuth } from '../auth/AuthContext'
import CreateGroupForm from '../components/CreateGroupForm'
import Notice from '../components/ui/Notice'
import { useGroupResults } from '../hooks/useGroupResults'
import { navigate } from '../routing/routes'
import { groupService } from '../services/groupDiscovery'
import type { NewStudyGroup } from '../types/studyGroup'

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
        <CreateGroupForm onCreate={(input) => saveGroup(input)} organizerName={user?.displayName} />
      )}
    </>
  )
}
