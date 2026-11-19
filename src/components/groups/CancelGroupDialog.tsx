import { useRef, useState } from 'react'
import { groupService } from '../../services/groupDiscovery'
import type { GroupView } from '../../types/groupDiscovery'
import Notice from '../ui/Notice'

export default function CancelGroupDialog({
  group,
  onCancelled,
}: {
  group: GroupView
  onCancelled: () => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  const submitting = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    if (submitting.current) return
    submitting.current = true
    setPending(true)
    setError('')
    try {
      await groupService.cancelGroup(group.id)
      if (!dialog.current) return
      dialog.current.close()
      await onCancelled()
    } catch (error) {
      if (dialog.current)
        setError(
          error instanceof Error
            ? error.message
            : 'Cancellation could not be saved. Please try again.',
        )
    } finally {
      submitting.current = false
      if (dialog.current) setPending(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="hh-text-button hh-danger-text"
        ref={opener}
        onClick={() => {
          setError('')
          dialog.current?.showModal()
          keepButton.current?.focus()
        }}
      >
        Cancel group
      </button>
      <dialog
        className="hh-cancel-dialog"
        ref={dialog}
        aria-labelledby="cancel-group-heading"
        aria-describedby="cancel-group-description"
        onCancel={(event) => {
          if (pending) event.preventDefault()
        }}
        onClose={() => opener.current?.focus()}
      >
        <h2 id="cancel-group-heading">Cancel this group?</h2>
        <p id="cancel-group-description">
          <strong>{group.title}</strong> will leave Discover. All {group.memberCount}{' '}
          {group.memberCount === 1 ? 'member' : 'members'}, including you, can still see it as
          cancelled in My Groups. Nobody can join or leave after cancellation.
        </p>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="hh-actions">
          <button
            type="button"
            className="hh-button hh-button-secondary"
            ref={keepButton}
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            Keep group
          </button>
          <button
            type="button"
            className="hh-button hh-danger-button"
            disabled={pending}
            onClick={() => {
              void confirm()
            }}
          >
            {pending ? 'Cancelling…' : 'Confirm cancellation'}
          </button>
        </div>
      </dialog>
    </>
  )
}
