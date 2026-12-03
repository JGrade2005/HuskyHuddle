import type { MarkerType } from '../types/markerTypes'
import type { StudyGroup, StudyLocation } from '../types/studyGroup'
import type { DemoAccount } from '../types/user'

// Fictional development fixtures for the local demo. Never used in production builds.

export const SAMPLE_ACCOUNTS: readonly DemoAccount[] = [
  ['maya', 'Maya R.', 'Computer Science', 2027],
  ['sam', 'Sam T.', 'Computer Engineering', 2026],
  ['devon', 'Devon K.', 'Mechanical Engineering', 2028],
  ['priya', 'Priya S.', 'Chemistry', 2028],
  ['jordan', 'Jordan L.', 'Economics', 2029],
  ['elena', 'Elena M.', 'History', 2027],
  ['noah', 'Noah B.', 'Physics', 2028],
  ['alex', 'Alex P.', 'Computer Science', 2027],
].map(([key, displayName, major, graduationYear]) => ({
  id: `sample-${key}`,
  email: `${key}.demo@uconn.edu`,
  displayName: String(displayName),
  major: String(major),
  graduationYear: Number(graduationYear),
  status: 'registered' as const,
}))

interface SampleGroup {
  id: string
  markerType: MarkerType
  title: string
  course: string
  courseName: string
  description: string
  location: StudyLocation
  // Days from today, then local start time. 'soon' means a few hours from now.
  when: { day: number; hour: number; minute?: number } | { soon: number }
  minutes: number
  capacity: number
  host: string
  members: string[]
  // Spot and pin on the floor plan, for buildings that have one (src/services/floorPlans.ts).
  place?: { floor: string; spot: string; x: number; y: number }
}

const SAMPLE_GROUPS: SampleGroup[] = [
  {
    id: 'example-quiet-hours',
    markerType: 'quiet',
    title: 'Quiet hours, bring headphones',
    course: 'CSE 2050',
    courseName: 'Data structures',
    description: 'Working through lab 8 on my own. Come sit and focus.',
    location: 'Homer Babbidge Library',
    when: { soon: 2 },
    minutes: 150,
    capacity: 6,
    host: 'maya',
    members: ['alex', 'elena'],
    place: { floor: '4', spot: '4-182 A·B, Table 4-4', x: 96, y: 21.7 },
  },
  {
    id: 'example-pointers',
    markerType: 'help',
    title: 'Stuck on pointers? Bring questions',
    course: 'CSE 3100',
    courseName: 'Systems programming',
    description: 'I took 3100 last spring. Happy to walk through malloc and pointer bugs.',
    location: 'Gentry Building',
    when: { soon: 3 },
    minutes: 90,
    capacity: 4,
    host: 'sam',
    members: ['noah'],
  },
  {
    id: 'example-linear-algebra',
    markerType: 'talk',
    title: 'Linear algebra problem set 9',
    course: 'MATH 2210Q',
    courseName: 'Linear algebra',
    description: 'Comparing answers on problems 4 through 9. Bring your attempts.',
    location: 'Student Union',
    when: { day: 1, hour: 17 },
    minutes: 90,
    capacity: 5,
    host: 'devon',
    members: ['priya', 'jordan', 'alex'],
    place: { floor: '1', spot: 'Student Lounges, Table 1-2', x: 50.3, y: 54.4 },
  },
  {
    id: 'example-chem-review',
    markerType: 'exam',
    title: 'Exam 3 review',
    course: 'CHEM 1128Q',
    courseName: 'General chemistry II',
    description: 'Chapters 14 to 16. Practice exam first, then questions.',
    location: 'McHugh Hall',
    when: { day: 1, hour: 19 },
    minutes: 120,
    capacity: 8,
    host: 'priya',
    members: ['maya', 'sam', 'devon', 'jordan', 'elena', 'noah', 'alex'],
  },
  {
    id: 'example-algorithms',
    markerType: 'quiet',
    title: 'Late night algorithms grind',
    course: 'CSE 3500',
    courseName: 'Algorithms',
    description: 'Staying until the problem set is done. Quiet company welcome.',
    location: 'Homer Babbidge Library',
    when: { day: 1, hour: 21, minute: 15 },
    minutes: 120,
    capacity: 4,
    host: 'alex',
    members: [],
    place: { floor: 'P', spot: '24-hour study P-169, Table P-11', x: 78.8, y: 39.8 },
  },
  {
    id: 'example-reading-block',
    markerType: 'quiet',
    title: 'Morning reading block',
    course: 'HIST 1502',
    courseName: 'US history since 1877',
    description: 'Phones away. Two 50 minute blocks with a break between.',
    location: 'Oak Hall',
    when: { day: 2, hour: 9 },
    minutes: 120,
    capacity: 8,
    host: 'elena',
    members: [],
  },
  {
    id: 'example-econ-midterm',
    markerType: 'talk',
    title: 'Midterm talk-through',
    course: 'ECON 1201',
    courseName: 'Microeconomics',
    description: 'Going over supply and demand shifts before the midterm.',
    location: 'School of Business',
    when: { day: 2, hour: 13 },
    minutes: 90,
    capacity: 6,
    host: 'jordan',
    members: ['sam'],
  },
  {
    id: 'example-physics-final',
    markerType: 'exam',
    title: 'Final exam prep',
    course: 'PHYS 1502Q',
    courseName: 'Physics for engineers II',
    description: 'Old finals, one topic per hour. Come for any part.',
    location: 'Homer Babbidge Library',
    when: { day: 3, hour: 15 },
    minutes: 180,
    capacity: 10,
    host: 'noah',
    members: ['maya', 'devon', 'priya', 'elena'],
    place: { floor: '1', spot: '1105 A·B, Table 1-12', x: 24.9, y: 34 },
  },
  {
    id: 'example-essay-review',
    markerType: 'talk',
    title: 'Essay peer review',
    course: 'ENGL 1007',
    courseName: 'Academic writing',
    description: 'Bring a printed draft. We swap and mark up each other’s essays.',
    location: 'Oak Hall',
    when: { day: 3, hour: 11 },
    minutes: 60,
    capacity: 4,
    host: 'elena',
    members: ['maya'],
  },
  {
    id: 'example-proofs',
    markerType: 'help',
    title: 'Proof writing help',
    course: 'CSE 2500',
    courseName: 'Discrete systems',
    description: 'Bring a proof you are stuck on. Induction especially.',
    location: 'Gentry Building',
    when: { day: 4, hour: 15, minute: 30 },
    minutes: 90,
    capacity: 5,
    host: 'sam',
    members: [],
  },
  {
    id: 'example-stats',
    markerType: 'talk',
    title: 'Homework 10 check-in',
    course: 'STAT 3025Q',
    courseName: 'Statistical methods',
    description: 'Quick hour to compare answers before it is due.',
    location: 'Student Union',
    when: { day: 5, hour: 15, minute: 30 },
    minutes: 60,
    capacity: 6,
    host: 'devon',
    members: ['jordan'],
    place: { floor: '1', spot: 'Student Lounges, Table 1-4', x: 59.6, y: 54.9 },
  },
]

const LATEST_SOON_HOUR = 21

function startTime(when: SampleGroup['when'], now: Date): Date {
  const start = new Date(now)
  if ('soon' in when) {
    start.setMinutes(0, 0, 0)
    start.setHours(start.getHours() + when.soon)
    // Too late tonight: move to tomorrow afternoon so the sample stays upcoming and readable.
    if (start.getDate() !== now.getDate() || start.getHours() > LATEST_SOON_HOUR) {
      start.setTime(now.getTime())
      start.setDate(start.getDate() + 1)
      start.setHours(12 + when.soon, 0, 0, 0)
    }
    return start
  }
  start.setDate(start.getDate() + when.day)
  start.setHours(when.hour, when.minute ?? 0, 0, 0)
  return start
}

/** Upcoming sample groups spread over the next week, timed relative to `now`. */
export function createSampleGroups(now = new Date()): StudyGroup[] {
  const nameOf = (key: string) =>
    SAMPLE_ACCOUNTS.find((account) => account.id === `sample-${key}`)?.displayName ?? key
  return SAMPLE_GROUPS.map(({ when, minutes, host, members, place, ...group }) => {
    const start = startTime(when, now)
    return {
      ...group,
      ...(place ? { floor: place.floor, roomSpot: place.spot, pinX: place.x, pinY: place.y } : {}),
      topic: group.title,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + minutes * 60_000).toISOString(),
      organizerId: `sample-${host}`,
      organizerName: nameOf(host),
      memberIds: [host, ...members].map((key) => `sample-${key}`),
    }
  })
}
