import type { Session } from '@supabase/supabase-js'

export interface RecoverySession {
  userId: string
  expiresAt: number
}

const KEY = 'husky-huddle.password-recovery.v1'
type RecoveryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// This is UI flow state, not a credential. Supabase still authorizes updateUser.
export function rememberRecovery(
  session: Session,
  storage: RecoveryStorage,
  now = Date.now(),
): RecoverySession {
  const recovery = {
    userId: session.user.id,
    expiresAt: Math.min(
      session.expires_at ? session.expires_at * 1000 : now + 3600000,
      now + 3600000,
    ),
  }
  try {
    storage.setItem(KEY, JSON.stringify(recovery))
  } catch {
    /* The current page can continue in memory. */
  }
  return recovery
}

export function restoreRecovery(
  session: Session,
  storage: RecoveryStorage,
  now = Date.now(),
): RecoverySession | null {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? 'null')
    if (
      saved?.userId === session.user.id &&
      typeof saved.expiresAt === 'number' &&
      saved.expiresAt > now &&
      saved.expiresAt <= now + 3600000
    )
      return saved
    storage.removeItem(KEY)
  } catch {
    /* Missing or corrupt UI state never enables recovery. */
  }
  return null
}

export function clearRecovery(storage: RecoveryStorage) {
  try {
    storage.removeItem(KEY)
  } catch {
    /* No credential is stored here. */
  }
}
