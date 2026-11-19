export interface UserProfile {
  id: string
  email: string
  displayName: string
  major: string
  graduationYear: number
}

export type ProfileEdits = Pick<UserProfile, 'displayName' | 'major' | 'graduationYear'>

export interface Credentials {
  email: string
}

// Password fields belong only to the registration form, never to persistence.
export interface Registration extends Credentials, ProfileEdits {}

export type DemoAccountStatus = 'pending-verification' | 'registered'

export interface DemoAccount extends UserProfile {
  status: DemoAccountStatus
}

export type DemoAccountSummary = Pick<DemoAccount, 'id' | 'email' | 'displayName' | 'status'>

export interface RegistrationResult {
  accountId: string
  email: string
}
