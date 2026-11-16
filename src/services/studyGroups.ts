import type { NewStudyGroup, StudyGroup } from '../types/studyGroup'
import { STUDY_LOCATIONS } from '../types/studyGroup'

export const DEMO_STUDENT = { id: 'demo-student', name: 'Demo student' }
const STORAGE_KEY = 'husky-huddle.groups.v1'

function isStudyGroup(value: unknown): value is StudyGroup {
  if (!value || typeof value !== 'object') return false
  const group = value as Record<string, unknown>
  return (
    ['id', 'title', 'course', 'description', 'organizerId', 'organizerName'].every(
      (key) => typeof group[key] === 'string' && (group[key] as string).trim().length > 0,
    ) &&
    STUDY_LOCATIONS.some((location) => location === group.location) &&
    typeof group.startsAt === 'string' &&
    Number.isFinite(Date.parse(group.startsAt)) &&
    typeof group.endsAt === 'string' &&
    Date.parse(group.endsAt) > Date.parse(group.startsAt) &&
    typeof group.capacity === 'number' &&
    Number.isInteger(group.capacity) &&
    group.capacity >= 1 &&
    group.capacity <= 50 &&
    Array.isArray(group.memberIds) &&
    group.memberIds.every((id: unknown) => typeof id === 'string' && id.length > 0) &&
    new Set(group.memberIds).size === group.memberIds.length &&
    group.memberIds.includes(group.organizerId) &&
    group.memberIds.length <= group.capacity
  )
}

export function createExamples(): StudyGroup[] {
  const meeting = new Date()
  meeting.setDate(meeting.getDate() + 1)
  meeting.setHours(15, 0, 0, 0)
  const startsAt = meeting.toISOString()
  const endsAt = new Date(meeting.getTime() + 60 * 60 * 1000).toISOString()
  return [
    {
      id: 'example-cse',
      title: 'Data structures practice',
      course: 'CSE 2050',
      description: 'Sample group: work through practice problems and compare approaches.',
      location: 'Homer Babbidge Library',
      startsAt,
      endsAt,
      capacity: 4,
      organizerId: 'sample-alex',
      organizerName: 'Alex (sample)',
      memberIds: ['sample-alex'],
    },
    {
      id: 'example-math',
      title: 'Calculus review',
      course: 'MATH 1131Q',
      description: 'Sample group: review derivatives and bring a question to discuss.',
      location: 'Student Union',
      startsAt,
      endsAt,
      capacity: 2,
      organizerId: 'sample-sam',
      organizerName: 'Sam (sample)',
      memberIds: ['sample-sam', 'sample-lee'],
    },
    ...(
      [
        ['Oak Hall', 'Writing workshop', 'ENGL 1007'],
        ['McHugh Hall', 'Chemistry problem session', 'CHEM 1127Q'],
        ['School of Business', 'Economics study circle', 'ECON 1201'],
        ['Gentry Building', 'Statistics practice', 'STAT 1000Q'],
      ] as const
    ).map(([location, title, course], index) => ({
      id: `example-campus-${index}`,
      title,
      course,
      description: 'Sample group: bring your notes and a few questions to work through together.',
      location,
      startsAt,
      endsAt,
      capacity: index + 3,
      organizerId: `sample-host-${index}`,
      organizerName: `${['Taylor', 'Jordan', 'Casey', 'Morgan'][index]} (sample)`,
      memberIds: [`sample-host-${index}`],
    })),
  ]
}

export function loadGroups(): { groups: StudyGroup[]; warning: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === null) return { groups: createExamples(), warning: '' }
    const parsed: unknown = JSON.parse(saved)
    if (
      !Array.isArray(parsed) ||
      !parsed.every(isStudyGroup) ||
      new Set(parsed.map((group) => group.id)).size !== parsed.length
    ) {
      throw new Error('Invalid saved groups')
    }
    return { groups: parsed, warning: '' }
  } catch {
    return {
      groups: createExamples(),
      warning:
        'Saved groups could not be read. Sample groups are shown. Changes will replace unreadable data if saving is available.',
    }
  }
}

export function saveGroups(groups: StudyGroup[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(groups))
    return true
  } catch {
    return false
  }
}

export function validateGroup(input: NewStudyGroup): string | null {
  if (!input.title.trim() || !input.course.trim() || !input.description.trim()) {
    return 'Enter a title, course or subject, and description.'
  }
  if (
    input.title.trim().length > 80 ||
    input.course.trim().length > 40 ||
    input.description.trim().length > 500
  ) {
    return 'Use at most 80 characters for the title, 40 for the course, and 500 for the description.'
  }
  if (!STUDY_LOCATIONS.includes(input.location)) return 'Choose a listed study location.'
  if (!Number.isInteger(input.capacity) || input.capacity < 2 || input.capacity > 50) {
    return 'Capacity must be a whole number between 2 and 50, including you.'
  }
  const start = Date.parse(input.startsAt)
  const end = Date.parse(input.endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Enter valid start and end times.'
  if (start <= Date.now()) return 'Choose a start time in the future.'
  if (end <= start) return 'The end time must be after the start time.'
  return null
}

export function createGroup(input: NewStudyGroup, organizerName = DEMO_STUDENT.name): StudyGroup {
  return {
    ...input,
    title: input.title.trim(),
    course: input.course.trim(),
    description: input.description.trim(),
    id: crypto.randomUUID(),
    organizerId: DEMO_STUDENT.id,
    organizerName,
    memberIds: [DEMO_STUDENT.id],
  }
}

export function toggleMembership(group: StudyGroup): StudyGroup {
  if (group.organizerId === DEMO_STUDENT.id || Date.parse(group.startsAt) <= Date.now())
    return group
  const joined = group.memberIds.includes(DEMO_STUDENT.id)
  if (!joined && group.memberIds.length >= group.capacity) return group
  return {
    ...group,
    memberIds: joined
      ? group.memberIds.filter((id) => id !== DEMO_STUDENT.id)
      : [...group.memberIds, DEMO_STUDENT.id],
  }
}
