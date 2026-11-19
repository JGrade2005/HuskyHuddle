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
  password: string
}

export interface Registration extends Credentials {
  graduationYear: number
}
