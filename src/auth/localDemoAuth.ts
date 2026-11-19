import {
  listDemoAccounts,
  registerDemoAccount,
  restoreDemoSession,
  signInDemoAccount,
  signOutDemoAccount,
  updateDemoProfile,
  verifyDemoAccount,
} from '../services/localDemoAccounts'
import { type AuthAdapter, previewResponse } from './authAdapter'

export const localDemoAuth: AuthAdapter = {
  restoreSession: async () => restoreDemoSession(),
  listAccounts: async () => listDemoAccounts(),
  signUp: async (registration) => {
    await previewResponse()
    const account = registerDemoAccount(registration)
    return { accountId: account.id, email: account.email }
  },
  verifyRegistration: async (accountId, code) => {
    await previewResponse()
    verifyDemoAccount(accountId, code)
  },
  signIn: async ({ email }) => {
    await previewResponse()
    signInDemoAccount(email)
  },
  signOut: async () => signOutDemoAccount(),
  updateProfile: async (edits, expectedUserId) => {
    await previewResponse()
    return updateDemoProfile(edits, expectedUserId)
  },
}
