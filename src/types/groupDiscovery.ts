import type { MarkerType } from './markerTypes'
import type { StudyLocation } from './studyGroup'

export interface GroupFilters {
  query: string
  location: string
  date: string
  timeOfDay: '' | 'morning' | 'afternoon' | 'evening'
  hasSpots: boolean
}

export const EMPTY_GROUP_FILTERS: GroupFilters = {
  query: '',
  location: '',
  date: '',
  timeOfDay: '',
  hasSpots: false,
}

export interface GroupView {
  id: string
  markerType: MarkerType
  title: string
  course: string
  courseName?: string
  topic?: string
  description: string
  location: StudyLocation
  roomSpot?: string
  floor?: string
  pinX?: number
  pinY?: number
  startsAt: string
  endsAt: string
  capacity: number
  memberCount: number
  availableSpots: number
  status: 'upcoming' | 'cancelled' | 'expired'
  organizer: { displayName: string }
  viewer: { isMember: boolean; isOrganizer: boolean }
  members?: { displayName: string; isOrganizer: boolean }[]
}
