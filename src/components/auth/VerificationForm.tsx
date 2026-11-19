import { type SubmitEvent, useState } from 'react'
import Field from '../ui/Field'
import Notice from '../ui/Notice'

interface VerificationFormProps {
  onVerify: (code: string) => Promise<void>
  onVerified: () => void
}

// The screen supplies the verification operation; this form only validates input shape.
export default function VerificationForm({ onVerify, onVerified }: VerificationFormProps) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    if (!/^[0-9]{6}$/.test(code)) {
      setError('Enter exactly six digits. Any six-digit code works in this demo.')
      requestAnimationFrame(() => form.querySelector('input')?.focus())
      return
    }
    setError('')
    setFeedback('')
    setPending(true)
    try {
      await onVerify(code)
      setCode('')
      onVerified()
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : 'Could not complete verification. Please try again.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="hh-form" onSubmit={submit} noValidate aria-busy={pending}>
      {feedback && <Notice kind="error">{feedback}</Notice>}
      <Field
        id="verification-code"
        name="code"
        type="text"
        label="Six-digit demo code"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        required
        value={code}
        disabled={pending}
        error={error}
        hint="No email is sent. Any six digits, including 000000, are accepted."
        onChange={(event) => {
          setCode(event.target.value)
          setError('')
          setFeedback('')
        }}
      />
      <button type="submit" className="hh-button" disabled={pending}>
        {pending ? 'Completing demo verification…' : 'Complete demo verification'}
      </button>
    </form>
  )
}
