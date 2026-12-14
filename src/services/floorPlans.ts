import { type LevelSource, LIBRARY_LEVELS, UNION_LEVELS } from './floorPlanData.ts'
import { PLAN_TABLES } from './planTableData.ts'

// Indoor floor plans for the two buildings in the design canvas: Homer Babbidge Library and the
// Student Union. Groups there can add a floor, a spot description, and a pin on the plan.
// Coordinates are percentages of the plan area, so they do not depend on screen size.

export type AreaKind =
  | 'open'
  | 'study'
  | 'group'
  | 'booth'
  | 'bookable'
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
  // The location's id in the API and database.
  locationId: string
  label: string
  levelWord: 'Level' | 'Floor'
  aspect: string
  insetX: number
  insetY: number
  orientation: string
  note: string
  // Placeholder table size, in percent of the plan.
  table: { width: number; height: number }
  // How far the plan zooms in. The wide Student Union plan needs more to make its tables usable
  // on a phone.
  maxZoom: number
  defaultLevel: string
  levels: FloorLevel[]
}

const KINDS: readonly AreaKind[] = [
  'open',
  'study',
  'group',
  'booth',
  'bookable',
  'room',
  'stacks',
  'core',
  'staff',
  'label',
  'void',
]

const BLOCKED: Partial<Record<AreaKind, string>> = {
  void: 'open to the floor below',
  bookable: 'a meeting room that has to be booked ahead',
  room: 'a classroom or service area',
  stacks: 'the book stacks',
  core: 'stairs, elevators, or restrooms',
  staff: 'a staff-only area',
}

// Open seating, such as a food court or cafe, is full of tables and chairs, so a group can meet
// anywhere in it and no table is held. Elsewhere groups meet at a table.
const PICK_TABLE = 'Pick a table.'
const PICK_SPOT = 'Pick a table or a spot in open seating.'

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
    locationId: 'homer-babbidge-library',
    label: 'Library',
    levelWord: 'Level',
    aspect: '100 / 64',
    insetX: 3,
    insetY: 4.5,
    orientation: 'South on the left, north on the right',
    note: "Simplified from the library's public floor maps. Room shapes and positions are approximate.",
    table: { width: 2.2, height: 2.6 },
    maxZoom: 4,
    defaultLevel: '1',
    levels: LIBRARY_LEVELS.map(libraryLevel),
  },
  {
    location: 'Student Union',
    locationId: 'student-union',
    label: 'Student Union',
    levelWord: 'Floor',
    aspect: '1650 / 556',
    insetX: 1,
    insetY: 2,
    orientation: 'Hillside Road at the top, the Mall at the bottom',
    note: "Simplified from the Student Union's public floor maps. Room numbers follow its legend. Shapes are approximate.",
    table: { width: 1.2, height: 3 },
    maxZoom: 6,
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
  | { ok: true; area: string; place: string; open?: boolean }
  | { ok: false; reason: string }
  | { ok: false; outside: true; reason: string }

export function hasOpenSeating(level: FloorLevel) {
  return level.areas.some((area) => area.kind === 'open')
}

// Decides whether (x, y) is in a study space: open seating, a study area, lounge, group or meeting
// room, or booth. Walkways, general areas, stairs, stacks, staff areas, classrooms, and meeting
// rooms that have to be booked are not.
export function checkPin(location: string, code: string, x: number, y: number): PinCheck {
  const plan = floorPlanFor(location)
  const level = plan && findLevel(plan, code)
  if (!plan || !level) return { ok: false, reason: 'This building has no floor plan.' }
  const inside = (rect: Rect) => x >= rect.x1 && x <= rect.x2 && y >= rect.y1 && y <= rect.y2
  if (!level.floors.some(inside))
    return { ok: false, outside: true, reason: 'That spot is outside the building.' }
  const pick = hasOpenSeating(level) ? PICK_SPOT : PICK_TABLE
  const hit = level.areas.filter((area) => area.kind !== 'label' && inside(area)).at(-1)
  if (!hit) return { ok: false, reason: `That is a walkway or general area. ${pick}` }
  const blocked = BLOCKED[hit.kind]
  if (blocked) return { ok: false, reason: `That is ${blocked}. ${pick}` }
  const area = hit.name || 'this area'
  return { ok: true, area, place: `${levelName(plan, code)}, ${area}`, open: hit.kind === 'open' }
}

export interface PlanTable extends Rect {
  // Fixed for good, because saved groups store it. Unique within a building.
  code: string
  label: string
  // A small room or booth that counts as one table.
  isRoom: boolean
  // Text for the group's spot description, such as "Study Space 1107, Table 1-4".
  spot: string
  x: number
  y: number
}

function parseTables(plan: FloorPlan, level: FloorLevel): PlanTable[] {
  const tables: PlanTable[] = []
  for (const line of (PLAN_TABLES[plan.location]?.[level.code] ?? '').trim().split('\n')) {
    if (!line.trim()) continue
    const [number, ...points] = numbers(line)
    const isRoom = points.length === 4
    const [x1, y1, x2, y2] = isRoom
      ? points
      : [
          points[0] - plan.table.width / 2,
          points[1] - plan.table.height / 2,
          points[0] + plan.table.width / 2,
          points[1] + plan.table.height / 2,
        ]
    const x = round((x1 + x2) / 2)
    const y = round((y1 + y2) / 2)
    const pin = checkPin(plan.location, level.code, x, y)
    // A plan change can leave a table somewhere pins are not allowed, or in open seating, which
    // has no tables. Its number stays unused.
    if (!pin.ok || pin.open) continue
    const code = `${level.code}-${number}`
    const label = `Table ${code}`
    const named = pin.area !== 'this area'
    tables.push({
      x1,
      y1,
      x2,
      y2,
      x,
      y,
      code,
      label,
      isRoom,
      spot: named ? `${pin.area}, ${label}` : label,
    })
  }
  return tables
}

const round = (value: number) => Math.round(value * 10) / 10

const tableCache = new Map<string, PlanTable[]>()

// Placeholder tables for a level. Positions and numbers are fixed in planTableData.ts.
export function planTables(location: string, code: string): PlanTable[] {
  const plan = floorPlanFor(location)
  const level = plan && findLevel(plan, code)
  if (!plan || !level) return []
  const key = `${location}/${code}`
  const tables = tableCache.get(key) ?? parseTables(plan, level)
  tableCache.set(key, tables)
  return tables
}

export function tableAt(location: string, code: string, x: number, y: number) {
  return planTables(location, code).find(
    (table) => x >= table.x1 && x <= table.x2 && y >= table.y1 && y <= table.y2,
  )
}

// Groups meet at a table or in open seating. A pin in open seating stays where it was put. Anywhere
// else it must land on a table, and moves to the table's middle.
export function placePin(location: string, code: string, x: number, y: number) {
  const check = checkPin(location, code, x, y)
  const plan = floorPlanFor(location)
  if (!plan || !check.ok) return { x, y, check }
  if (check.open) return { x: round(x), y: round(y), check }
  const table = tableAt(location, code, x, y)
  if (!table) {
    const level = findLevel(plan, code)
    const pick = level && hasOpenSeating(level) ? PICK_SPOT : PICK_TABLE
    const missed: PinCheck = { ok: false, reason: `There is no table there. ${pick}` }
    return { x, y, check: missed }
  }
  const named: PinCheck = {
    ok: true,
    area: table.spot,
    place: `${levelName(plan, code)}, ${table.spot}`,
  }
  return { x: table.x, y: table.y, check: named, table }
}

export const TABLE_TAKEN = 'Another group has that table at this time. Choose another table.'

export interface OpenSpot {
  name: string
  x: number
  y: number
}

// One spot in each open seating area on a level, for choosing it from a list instead of the plan:
// the open seating point of that area nearest the middle of all its parts.
export function openSpots(location: string, code: string): OpenSpot[] {
  const plan = floorPlanFor(location)
  const level = plan && findLevel(plan, code)
  if (!plan || !level) return []
  const spots: OpenSpot[] = []
  const parts = level.areas.filter((area) => area.kind === 'open')
  for (const name of new Set(parts.map((part) => part.name))) {
    const own = parts.filter((part) => part.name === name)
    const x1 = Math.min(...own.map((part) => part.x1))
    const y1 = Math.min(...own.map((part) => part.y1))
    const x2 = Math.max(...own.map((part) => part.x2))
    const y2 = Math.max(...own.map((part) => part.y2))
    const points = []
    for (let i = 1; i < 20; i++)
      for (let j = 1; j < 20; j++)
        points.push({ x: round(x1 + ((x2 - x1) * i) / 20), y: round(y1 + ((y2 - y1) * j) / 20) })
    const open = points
      .filter((point) => {
        const check = checkPin(location, code, point.x, point.y)
        return check.ok && check.open && check.area === (name || 'this area')
      })
      .sort(
        (a, b) =>
          Math.hypot(a.x - (x1 + x2) / 2, a.y - (y1 + y2) / 2) -
          Math.hypot(b.x - (x1 + x2) / 2, b.y - (y1 + y2) / 2),
      )[0]
    if (open) spots.push({ name: name || 'Open seating', ...open })
  }
  return spots
}

interface Booking {
  location: string
  floor?: string
  pinX?: number
  pinY?: number
  startsAt: string
  endsAt: string
  status?: string
}

// Codes of the tables that other groups hold on a floor during a meeting time.
export function takenTables(
  groups: Booking[],
  location: string,
  floor: string,
  startsAt: string,
  endsAt: string,
) {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  const taken = new Set<string>()
  for (const group of groups) {
    if (group.location !== location || group.floor !== floor || group.status === 'cancelled')
      continue
    if (group.pinX === undefined || group.pinY === undefined) continue
    if (!(Date.parse(group.startsAt) < end && Date.parse(group.endsAt) > start)) continue
    const table = tableAt(location, floor, group.pinX, group.pinY)
    if (table) taken.add(table.code)
  }
  return taken
}

// A free table for a group that has no valid one, starting with the building's main floor.
export function findFreeTable(
  groups: Booking[],
  location: string,
  startsAt: string,
  endsAt: string,
) {
  const plan = floorPlanFor(location)
  if (!plan) return undefined
  const codes = [plan.defaultLevel, ...plan.levels.map((level) => level.code)]
  for (const floor of codes) {
    const taken = takenTables(groups, location, floor, startsAt, endsAt)
    const table = planTables(location, floor).find((entry) => !taken.has(entry.code))
    if (table) return { floor, table }
  }
  return undefined
}
