import type { ProfileEdits } from '../types/user'

export function validateEmail(email: string): string | undefined {
  const value = email.trim()
  const local = value.split('@')[0]
  if (!value) return 'Enter your UConn email address.'
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
    value.length > 254 ||
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..')
  ) {
    return 'Enter a valid email address, such as student@uconn.edu.'
  }
  if (!/^[^\s@]+@uconn\.edu$/i.test(value)) return 'Use your @uconn.edu email address.'
  return undefined
}

export function validateGraduationYear(year: number): string | undefined {
  const currentYear = new Date().getFullYear()
  if (!Number.isInteger(year) || year < currentYear || year > currentYear + 10) {
    return `Choose an expected graduation year from ${currentYear} to ${currentYear + 10}.`
  }
  return undefined
}

export function validateProfileEdits(
  profile: ProfileEdits,
): Partial<Record<keyof ProfileEdits, string>> {
  return {
    displayName:
      !profile.displayName.trim() || profile.displayName.trim().length > 40
        ? 'Enter a display name between 1 and 40 characters.'
        : undefined,
    major:
      !profile.major.trim() || profile.major.trim().length > 60
        ? 'Enter a major between 1 and 60 characters.'
        : undefined,
    graduationYear: validateGraduationYear(profile.graduationYear),
  }
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean)
}

export function validatePasswordFields(password: string, confirmation: string) {
  return {
    password: !password.trim()
      ? 'Enter your password.'
      : password.length < 10
        ? 'Use at least 10 characters.'
        : undefined,
    confirmPassword: !confirmation
      ? 'Confirm your password.'
      : password !== confirmation
        ? 'The passwords do not match.'
        : undefined,
  }
}
