export const ACADEMIC_YEARS = [
  'First year',
  'Sophomore',
  'Junior',
  'Senior',
  'Graduate',
  'Other',
] as const

export interface StudentProfile {
  name: string
  major: string
  year: (typeof ACADEMIC_YEARS)[number]
  bio: string
}
