import type {
  DemoAccount,
  DemoAccountSummary,
  ProfileEdits,
  Registration,
  UserProfile,
} from '../types/user'
import { hasErrors, validateEmail, validateProfileEdits } from './accountValidation'
import { SAMPLE_ACCOUNTS } from './demoFixtures'

const ACCOUNTS_KEY = 'husky-huddle.local-demo-accounts.v1'
const SESSION_KEY = 'husky-huddle.local-demo-session.v1'

function requireDemoMode() {
  if (!import.meta.env.DEV) throw new Error('Local demo accounts are disabled in this build.')
}

function readAccounts(): DemoAccount[] {
  requireDemoMode()
  let raw: string | null
  try {
    raw = localStorage.getItem(ACCOUNTS_KEY)
  } catch {
    throw new Error(
      'Browser storage is unavailable. Allow storage for this site to use local demo accounts.',
    )
  }
  // A fresh browser starts with the fictional sample accounts so demo groups have real hosts.
  if (raw === null) return SAMPLE_ACCOUNTS.map((account) => ({ ...account }))
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) throw new Error('Invalid accounts')
    const accounts = parsed.map((value: unknown): DemoAccount => {
      if (!value || typeof value !== 'object') throw new Error('Invalid account')
      const account = value as Record<string, unknown>
      if (
        typeof account.id !== 'string' ||
        !account.id.trim() ||
        typeof account.email !== 'string' ||
        validateEmail(account.email) ||
        typeof account.displayName !== 'string' ||
        !account.displayName.trim() ||
        account.displayName.length > 40 ||
        typeof account.major !== 'string' ||
        !account.major.trim() ||
        account.major.length > 60 ||
        typeof account.graduationYear !== 'number' ||
        !Number.isInteger(account.graduationYear) ||
        account.graduationYear < 2000 ||
        account.graduationYear > 2200 ||
        (account.status !== 'registered' && account.status !== 'pending-verification')
      )
        throw new Error('Invalid account')
      return {
        id: account.id,
        email: account.email.trim().toLowerCase(),
        displayName: account.displayName,
        major: account.major,
        graduationYear: account.graduationYear,
        status: account.status,
      }
    })
    if (
      new Set(accounts.map((account) => account.email)).size !== accounts.length ||
      new Set(accounts.map((account) => account.id)).size !== accounts.length
    )
      throw new Error('Duplicate accounts')
    return accounts
  } catch {
    throw new Error(
      'Saved demo accounts could not be read. They have not been replaced. See the demo storage reset instructions before trying again.',
    )
  }
}

function writeAccounts(accounts: DemoAccount[]) {
  requireDemoMode()
  // Explicitly whitelist fields. No password, code, token, or arbitrary input is serialized.
  const data = accounts.map(({ id, email, displayName, major, graduationYear, status }) => ({
    id,
    email,
    displayName,
    major,
    graduationYear,
    status,
  }))
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(data))
  } catch {
    throw new Error(
      'Could not save local demo data. Your changes have not been saved. Allow browser storage and try again.',
    )
  }
}

function publicProfile(account: DemoAccount): UserProfile {
  const { id, email, displayName, major, graduationYear } = account
  return { id, email, displayName, major, graduationYear }
}

export function listDemoAccounts(): DemoAccountSummary[] {
  return readAccounts().map(({ id, email, displayName, status }) => ({
    id,
    email,
    displayName,
    status,
  }))
}

export function registerDemoAccount(registration: Registration): DemoAccount {
  const email = registration.email.trim().toLowerCase()
  if (validateEmail(email) || hasErrors(validateProfileEdits(registration))) {
    throw new Error('Check your email and profile fields before registering.')
  }
  const accounts = readAccounts()
  if (accounts.some((account) => account.email === email)) {
    throw new Error(
      'That email already has a local demo account. Sign in, or resume demo verification from the Sign In page.',
    )
  }
  const account: DemoAccount = {
    id: crypto.randomUUID(),
    email,
    displayName: registration.displayName.trim(),
    major: registration.major.trim(),
    graduationYear: registration.graduationYear,
    status: 'pending-verification',
  }
  writeAccounts([...accounts, account])
  return account
}

export function verifyDemoAccount(accountId: string, code: string) {
  if (!/^[0-9]{6}$/.test(code))
    throw new Error('Enter exactly six digits. Any six-digit code works in this demo.')
  const accounts = readAccounts()
  if (!accounts.some((account) => account.id === accountId))
    throw new Error('This local account was not found. Please register again.')
  writeAccounts(
    accounts.map((account) =>
      account.id === accountId ? { ...account, status: 'registered' } : account,
    ),
  )
}

export function restoreDemoSession(): UserProfile | null {
  requireDemoMode()
  let id: string | null
  try {
    id = sessionStorage.getItem(SESSION_KEY)
  } catch {
    throw new Error('The demo session could not be read. Allow browser storage and sign in again.')
  }
  if (!id) return null
  const account = readAccounts().find(
    (account) => account.id === id && account.status === 'registered',
  )
  return account ? publicProfile(account) : null
}

export function signInDemoAccount(email: string) {
  const account = readAccounts().find((account) => account.email === email.trim().toLowerCase())
  if (!account)
    throw new Error(
      'No local demo account exists for that email. Create an account in this browser first.',
    )
  if (account.status !== 'registered')
    throw new Error('Complete demo verification before signing in. Use the resume link below.')
  try {
    sessionStorage.setItem(SESSION_KEY, account.id)
  } catch {
    throw new Error('Could not save your demo session. Allow browser storage and try again.')
  }
}

export function signOutDemoAccount() {
  requireDemoMode()
  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    throw new Error('Could not clear your demo session. Please try signing out again.')
  }
}

export function updateDemoProfile(edits: ProfileEdits, expectedUserId: string): UserProfile {
  if (hasErrors(validateProfileEdits(edits)))
    throw new Error('Check the highlighted profile fields.')
  const current = restoreDemoSession()
  if (!current)
    throw new Error('Sign in to a registered local demo account before saving your profile.')
  if (current.id !== expectedUserId)
    throw new Error('The selected demo account changed. Reopen your profile before saving.')
  const accounts = readAccounts()
  const updated = {
    ...current,
    displayName: edits.displayName.trim(),
    major: edits.major.trim(),
    graduationYear: edits.graduationYear,
  }
  writeAccounts(
    accounts.map((account) =>
      account.id === current.id ? { ...updated, status: account.status } : account,
    ),
  )
  return updated
}
