import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import type { EmailAction } from '../auth/authFeedback'

export function useAuthEmailCooldown(kind: EmailAction, email: string) {
  const { emailCooldown } = useAuth()
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => tick((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return emailCooldown(kind, email)
}
