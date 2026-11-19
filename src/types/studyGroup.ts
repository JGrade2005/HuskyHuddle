import type { MarkerType } from './markerTypes'

export const STUDY_LOCATIONS = [
  'Homer Babbidge Library',
  'Student Union',
  'Oak Hall',
  'McHugh Hall',
  'School of Business',
  'Gentry Building',
] as const
export type StudyLocation = (typeof STUDY_LOCATIONS)[number]

export interface StudyGroup {
  id: string
  markerType?: MarkerType
  title: string
  course: string
  courseName?: string
  topic?: string
  status?: 'scheduled' | 'cancelled'
  description: string
  location: StudyLocation
  startsAt: string
  endsAt: string
  capacity: number
  organizerId: string
  organizerName: string
  memberIds: string[]
}

export type NewStudyGroup = Pick<
  StudyGroup,
  | 'title'
  | 'course'
  | 'description'
  | 'location'
  | 'startsAt'
  | 'endsAt'
  | 'capacity'
  | 'markerType'
>

export type GroupEdits = Pick<
  NewStudyGroup,
  'title' | 'course' | 'description' | 'capacity' | 'markerType'
>
export type GroupFieldErrors = Partial<Record<keyof NewStudyGroup, string>>
