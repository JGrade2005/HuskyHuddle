import { type LevelSource, LIBRARY_LEVELS, UNION_LEVELS } from './floorPlanData.ts'

// Indoor floor plans for the two buildings in the design canvas: Homer Babbidge Library and the
// Student Union. Groups there can add a floor, a spot description, and a pin on the plan.
// Coordinates are percentages of the plan area, so they do not depend on screen size.

export type AreaKind =
  | 'study'
  | 'group'
  | 'booth'
  | 'room'
  | 'stacks'
  | 'core'
  | 'staff'
  | 'label'
  | 'void'

export interface Rect {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Area extends Rect {
  kind: AreaKind
  label: string
  // The room this area belongs to. Student Union rooms can span several unlabelled rectangles.
  name: string
}

export interface PlanShape {
  kind: AreaKind | 'floor'
  fill: string
  edge: string
}

export interface PlanLabel {
  text: string
  kind: AreaKind
  left: number
  top: number
  width: number
  height: number
  vertical: boolean
  size: 'small' | 'medium' | 'large'
}

export interface FloorLevel {
  code: string
  name: string
  floors: Rect[]
  areas: Area[]
  // Student Union levels are drawn as SVG outlines on the 1650 x 556 plan.
  svg?: { floor: PlanShape; shapes: PlanShape[]; labels: PlanLabel[] }
}

export interface FloorPlan {
  location: 'Homer Babbidge Library' | 'Student Union'
  label: string
  levelWord: 'Level' | 'Floor'
  aspect: string
  insetX: number
  insetY: number
  orientation: string
  note: string
  // Student Union pins may only go on public study spaces: lounges, lobbies, and meeting rooms.
  publicOnly: boolean
  defaultLevel: string
  levels: FloorLevel[]
}

const KINDS: readonly AreaKind[] = [
  'study',
  'group',
  'booth',
  'room',
  'stacks',
  'core',
  'staff',
  'label',
  'void',
]

const BLOCKED: Partial<Record<AreaKind, string>> = {
  void: 'open to the floor below',
  room: 'a classroom or service desk',
  stacks: 'the book stacks',
  core: 'stairs, elevators, or restrooms',
  staff: 'a staff-only area',
}

const UNION_WIDTH = 1650
const UNION_HEIGHT = 556
const GRID = 5

function numbers(text: string) {
  return text.trim().split(/\s+/).map(Number)
}

// Plan labels that are abbreviated to fit the drawing, with the name used in text.
const NAMES: Record<string, string> = { Mtg: 'Small meeting room' }

function parseAreas(text: string) {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [kind, x1, y1, x2, y2, ...label] = line.trim().split(/\s+/)
      if (!KINDS.includes(kind as AreaKind)) throw new Error(`Unknown floor plan area: ${kind}`)
      return {
        kind: kind as AreaKind,
        x1: Number(x1),
        y1: Number(y1),
        x2: Number(x2),
        y2: Number(y2),
        label: label.join(' '),
        name: NAMES[label.join(' ')] ?? label.join(' '),
      }
    })
}

// In the Student Union data an unlabelled area right after one of the same kind is another part
// of that room (see unionSvg), so it takes that room's name.
function nameParts(areas: Area[]) {
  return areas.map((area, index) => {
    if (area.label || index === 0) return area
    let previous = index - 1
    while (previous > 0 && !areas[previous].label && areas[previous].kind === area.kind) previous--
    const owner = areas[previous]
    const chained = areas
      .slice(previous + 1, index)
      .every((part) => part.kind === area.kind && !part.label)
    return owner.kind === area.kind && owner.label && chained ? { ...area, name: owner.name } : area
  })
}

function parseFloors(text: string): Rect[] {
  return text.split(';').map((part) => {
    const [x1, y1, x2, y2] = numbers(part)
    return { x1, y1, x2, y2 }
  })
}

const snap = (value: number) => Math.round(value / GRID) * GRID

function snapRect<T extends Rect>(rect: T): T {
  return { ...rect, x1: snap(rect.x1), y1: snap(rect.y1), x2: snap(rect.x2), y2: snap(rect.y2) }
}

function toPercent<T extends Rect>(rect: T): T {
  return {
    ...rect,
    x1: (rect.x1 / UNION_WIDTH) * 100,
    y1: (rect.y1 / UNION_HEIGHT) * 100,
    x2: (rect.x2 / UNION_WIDTH) * 100,
    y2: (rect.y2 / UNION_HEIGHT) * 100,
  }
}

// Builds one SVG region from grid-aligned rectangles: a fill path, plus an outline path that only
// traces the region's outer edges, so multi-part rooms have no seams.
function shape(rects: Rect[]) {
  const cells = new Set<string>()
  for (const rect of rects)
    for (let y = rect.y1; y < rect.y2; y += GRID)
      for (let x = rect.x1; x < rect.x2; x += GRID) cells.add(`${x},${y}`)
  const has = (x: number, y: number) => cells.has(`${x},${y}`)
  const across: Record<number, number[]> = {}
  const down: Record<number, number[]> = {}
  const push = (table: Record<number, number[]>, key: number, value: number) => {
    table[key] ??= []
    table[key].push(value)
  }
  for (const cell of cells) {
    const [x, y] = cell.split(',').map(Number)
    if (!has(x, y - GRID)) push(across, y, x)
    if (!has(x, y + GRID)) push(across, y + GRID, x)
    if (!has(x - GRID, y)) push(down, x, y)
    if (!has(x + GRID, y)) push(down, x + GRID, y)
  }
  let edge = ''
  const runs = (values: number[], emit: (from: number, to: number) => void) => {
    const sorted = [...new Set(values)].sort((a, b) => a - b)
    let first = sorted[0]
    let previous = sorted[0]
    for (let index = 1; index <= sorted.length; index++) {
      if (index < sorted.length && sorted[index] === previous + GRID) {
        previous = sorted[index]
        continue
      }
      emit(first, previous + GRID)
      first = sorted[index]
      previous = sorted[index]
    }
  }
  for (const [y, xs] of Object.entries(across))
    runs(xs, (from, to) => {
      edge += `M${from} ${y}H${to}`
    })
  for (const [x, ys] of Object.entries(down))
    runs(ys, (from, to) => {
      edge += `M${x} ${from}V${to}`
    })
  const fill = rects
    .map((rect) => `M${rect.x1} ${rect.y1}H${rect.x2}V${rect.y2}H${rect.x1}Z`)
    .join('')
  return { fill, edge }
}

function unionSvg(floors: Rect[], areas: Area[]): FloorLevel['svg'] {
  // An unlabelled area right after another of the same kind is another part of that room.
  const regions: { kind: AreaKind; label: string; rects: Rect[] }[] = []
  for (const area of areas) {
    const last = regions.at(-1)
    if (!area.label && last && last.kind === area.kind) last.rects.push(area)
    else regions.push({ kind: area.kind, label: area.label, rects: [area] })
  }
  const labels = regions
    .filter((region) => region.label)
    .map((region) => {
      const big = [...region.rects].sort(
        (a, b) => (b.x2 - b.x1) * (b.y2 - b.y1) - (a.x2 - a.x1) * (a.y2 - a.y1),
      )[0]
      const width = big.x2 - big.x1
      const height = big.y2 - big.y1
      const vertical = height > 2.2 * width && width < 80
      const span = vertical ? height : width
      return {
        text: region.label,
        kind: region.kind,
        left: ((big.x1 + big.x2) / 2 / UNION_WIDTH) * 100,
        top: ((big.y1 + big.y2) / 2 / UNION_HEIGHT) * 100,
        width: ((vertical ? width : width - 6) / UNION_WIDTH) * 100,
        height: ((vertical ? height - 6 : height) / UNION_HEIGHT) * 100,
        vertical,
        size:
          span < 110 ? ('small' as const) : span < 170 ? ('medium' as const) : ('large' as const),
      }
    })
  return {
    floor: { kind: 'floor', ...shape(floors) },
    shapes: regions.map((region) => ({ kind: region.kind, ...shape(region.rects) })),
    labels,
  }
}

function libraryLevel(source: LevelSource): FloorLevel {
  return {
    code: source.code,
    name: source.name,
    floors: parseFloors(source.floors),
    areas: parseAreas(source.areas),
  }
}

function unionLevel(source: LevelSource): FloorLevel {
  const floors = parseFloors(source.floors).map(snapRect)
  const areas = nameParts(parseAreas(source.areas).map(snapRect))
  return {
    code: source.code,
    name: source.name,
    floors: floors.map(toPercent),
    areas: areas.map(toPercent),
    svg: unionSvg(floors, areas),
  }
}

export const FLOOR_PLANS: FloorPlan[] = [
  {
    location: 'Homer Babbidge Library',
    label: 'Library',
    levelWord: 'Level',
    aspect: '100 / 64',
    insetX: 3,
    insetY: 4.5,
    orientation: 'South on the left, north on the right',
    note: "Simplified from the library's public floor maps. Room shapes and positions are approximate.",
    publicOnly: false,
    defaultLevel: '1',
    levels: LIBRARY_LEVELS.map(libraryLevel),
  },
  {
    location: 'Student Union',
    label: 'Student Union',
    levelWord: 'Floor',
    aspect: '1650 / 556',
    insetX: 1,
    insetY: 2,
    orientation: 'Hillside Road at the top, the Mall at the bottom',
    note: "Simplified from the Student Union's public floor maps. Room numbers follow its legend. Shapes are approximate.",
    publicOnly: true,
    defaultLevel: '1',
    levels: UNION_LEVELS.map(unionLevel),
  },
]

export function floorPlanFor(location: string) {
  return FLOOR_PLANS.find((plan) => plan.location === location)
}

export function hasFloorPlan(location: string) {
  return Boolean(floorPlanFor(location))
}

export function levelName(plan: FloorPlan, code: string) {
  return plan.levelWord === 'Level' && code === 'P' ? 'Plaza' : `${plan.levelWord} ${code}`
}

export function findLevel(plan: FloorPlan, code: string) {
  return plan.levels.find((level) => level.code === code)
}

export type PinCheck =
  | { ok: true; area: string; place: string }
  | { ok: false; reason: string }
  | { ok: false; outside: true; reason: string }

// Decides whether a pin can go at (x, y) on a level. Pins cannot go on stairs, stacks, staff
// areas, classrooms, or open-to-below space, and Student Union pins need a public study space.
export function checkPin(location: string, code: string, x: number, y: number): PinCheck {
  const plan = floorPlanFor(location)
  const level = plan && findLevel(plan, code)
  if (!plan || !level) return { ok: false, reason: 'This building has no floor plan.' }
  const inside = (rect: Rect) => x >= rect.x1 && x <= rect.x2 && y >= rect.y1 && y <= rect.y2
  if (!level.floors.some(inside))
    return { ok: false, outside: true, reason: 'That spot is outside the building.' }
  const hit = level.areas.filter((area) => area.kind !== 'label' && inside(area)).at(-1)
  let blocked = hit ? BLOCKED[hit.kind] : undefined
  if (plan.publicOnly && !blocked && (!hit || (hit.kind !== 'study' && hit.kind !== 'group')))
    blocked = hit ? 'not a public study space' : 'a hallway'
  if (blocked)
    return {
      ok: false,
      reason: `That is ${blocked}.${plan.publicOnly ? ' Pick a lounge, lobby, the Food Court, or a meeting room.' : ''}`,
    }
  const area = hit?.name || (hit ? 'this area' : 'open floor')
  return { ok: true, area, place: `${levelName(plan, code)}, ${area}` }
}

export interface SpotChoice {
  label: string
  x: number
  y: number
}

// Named study spaces on a level, each with a point inside it where a pin is allowed. The Create
// Group form lists these so a spot can be chosen without clicking the plan.
export function spotChoices(location: string, code: string): SpotChoice[] {
  const plan = floorPlanFor(location)
  const level = plan && findLevel(plan, code)
  if (!plan || !level) return []
  const choices = new Map<string, SpotChoice>()
  const steps = [0.5, 0.35, 0.65, 0.2, 0.8]
  for (const area of level.areas) {
    if (!['study', 'group', 'booth'].includes(area.kind) || !area.name || choices.has(area.name))
      continue
    search: for (const fy of steps)
      for (const fx of steps) {
        const x = Math.round((area.x1 + fx * (area.x2 - area.x1)) * 10) / 10
        const y = Math.round((area.y1 + fy * (area.y2 - area.y1)) * 10) / 10
        const pin = checkPin(location, code, x, y)
        if (pin.ok && pin.area === area.name) {
          choices.set(area.name, { label: area.name, x, y })
          break search
        }
      }
  }
  // Library floors also allow pins on open floor between rooms, which has no name of its own.
  if (!plan.publicOnly)
    search: for (const floor of level.floors)
      for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85])
        for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) {
          const x = Math.round((floor.x1 + fx * (floor.x2 - floor.x1)) * 10) / 10
          const y = Math.round((floor.y1 + fy * (floor.y2 - floor.y1)) * 10) / 10
          const pin = checkPin(location, code, x, y)
          if (pin.ok && pin.area === 'open floor') {
            choices.set('Open floor', { label: 'Open floor', x, y })
            break search
          }
        }
  return [...choices.values()]
}
