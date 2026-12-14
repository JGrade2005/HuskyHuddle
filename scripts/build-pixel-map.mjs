// Builds the pixel campus map (src/services/pixelMapData.ts) from OpenStreetMap data.
//
//   node scripts/build-pixel-map.mjs            downloads the area from the Overpass API
//   node scripts/build-pixel-map.mjs osm.json   uses a saved Overpass JSON response
//
// Buildings, water, and lawns become 4 px cells, like the design canvas. Roads and footpaths stay
// as lines. The map data is (c) OpenStreetMap contributors under the ODbL, so the app shows that
// attribution whenever this map is on screen. Rerun this after the campus changes in OSM.
// Run `npm run format` afterwards so the generated file matches the project style.

import { readFileSync, writeFileSync } from 'node:fs'
import { projectToPixelMap } from '../src/services/pixelMapProjection.ts'

const OUTPUT = new URL('../src/services/pixelMapData.ts', import.meta.url)

// The downloaded area, from Swan Lake in the north to Mirror Lake in the east, and the map size
// in pixels at 0.8 m per pixel. Width and height must be multiples of the 4 px cell.
const BBOX = '41.8030,-72.2600,41.8115,-72.2465'
const FRAME = {
  center: [41.80725, -72.25325],
  width: 1400,
  height: 1180,
  metersPerPixel: 0.8,
}
const { width: WIDTH, height: HEIGHT } = FRAME
const CELL = 4
const QUERY = `[out:json][timeout:25];(
  nwr["building"](${BBOX});
  nwr["natural"="water"](${BBOX});
  way["highway"](${BBOX});
  way["leisure"~"^(park|pitch|garden)$"](${BBOX});
  way["landuse"~"^(grass|recreation_ground|meadow)$"](${BBOX});
);out geom;`

const project = (lat, lng) => projectToPixelMap(FRAME, lat, lng)

async function load() {
  const file = process.argv[2]
  if (file) return JSON.parse(readFileSync(file, 'utf8'))
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'husky-huddle-pixel-map/1.0' },
    body: new URLSearchParams({ data: QUERY }),
  })
  if (!response.ok) throw new Error(`Overpass returned ${response.status}. Try again later.`)
  return response.json()
}

function rings(element) {
  const toRing = (geometry) => geometry.map((point) => project(point.lat, point.lon))
  if (element.type === 'way' && element.geometry) return [toRing(element.geometry)]
  if (element.type === 'relation')
    return element.members
      .filter((member) => member.geometry)
      .map((member) => toRing(member.geometry))
  return []
}

// Even-odd fill, so inner rings (courtyards, islands) stay empty.
function inside(x, y, polygon) {
  let hit = false
  for (const ring of polygon)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
    }
  return hit
}

function rasterize(polygons) {
  const columns = WIDTH / CELL
  const rows = HEIGHT / CELL
  const cells = new Uint8Array(columns * rows)
  for (const polygon of polygons) {
    const points = polygon.flat()
    const xs = points.map((point) => point[0])
    const ys = points.map((point) => point[1])
    const left = Math.max(0, Math.floor(Math.min(...xs) / CELL))
    const right = Math.min(columns - 1, Math.ceil(Math.max(...xs) / CELL))
    const top = Math.max(0, Math.floor(Math.min(...ys) / CELL))
    const bottom = Math.min(rows - 1, Math.ceil(Math.max(...ys) / CELL))
    for (let row = top; row <= bottom; row++)
      for (let column = left; column <= right; column++)
        if (inside(column * CELL + CELL / 2, row * CELL + CELL / 2, polygon))
          cells[row * columns + column] = 1
  }
  return { cells, columns, rows }
}

// Turns filled cells into rectangles: runs along each row, stacked while the next row repeats them.
function cellsToPath({ cells, columns, rows }) {
  const open = new Map()
  const rects = []
  for (let row = 0; row <= rows; row++) {
    const runs = new Set()
    if (row < rows)
      for (let column = 0; column < columns; column++) {
        if (!cells[row * columns + column]) continue
        const start = column
        while (column + 1 < columns && cells[row * columns + column + 1]) column++
        runs.add(`${start},${column - start + 1}`)
      }
    for (const [key, rect] of open)
      if (!runs.has(key)) {
        rects.push(rect)
        open.delete(key)
      }
    for (const key of runs) {
      if (open.has(key)) open.get(key).height++
      else {
        const [x, width] = key.split(',').map(Number)
        open.set(key, { x, y: row, width, height: 1 })
      }
    }
  }
  return rects
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map(
      (rect) =>
        `M${rect.x * CELL} ${rect.y * CELL}h${rect.width * CELL}v${rect.height * CELL}h-${rect.width * CELL}z`,
    )
    .join('')
}

const ROAD_KIND = {
  primary: 'major',
  secondary: 'major',
  tertiary: 'major',
  residential: 'minor',
  unclassified: 'minor',
  service: 'service',
  footway: 'path',
  pedestrian: 'path',
  path: 'path',
  cycleway: 'path',
  steps: 'path',
}

// Drops points that sit within a pixel of the line between their neighbours (Douglas-Peucker).
function simplify(points, tolerance = 1) {
  if (points.length < 3) return points
  const [x1, y1] = points[0]
  const [x2, y2] = points.at(-1)
  const length = Math.hypot(x2 - x1, y2 - y1) || 1
  let far = 0
  let index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]
    const distance = Math.abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / length
    if (distance > far) {
      far = distance
      index = i
    }
  }
  if (far <= tolerance) return [points[0], points.at(-1)]
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ]
}

function linePath(geometry) {
  const points = []
  for (const point of simplify(geometry.map((entry) => project(entry.lat, entry.lon)))) {
    const [x, y] = point.map(Math.round)
    const last = points.at(-1)
    if (!last || last[0] !== x || last[1] !== y) points.push([x, y])
  }
  if (points.length < 2) return ''
  return `M${points.map((point) => point.join(' ')).join('L')}`
}

function centroid(polygon) {
  const ring = polygon[0]
  const sum = ring.reduce((total, point) => [total[0] + point[0], total[1] + point[1]], [0, 0])
  return [Math.round(sum[0] / ring.length), Math.round(sum[1] / ring.length)]
}

const data = await load()
const tags = (element) => element.tags ?? {}
const isWater = (element) => tags(element).natural === 'water'
const isBuilding = (element) => 'building' in tags(element)
const isGreen = (element) =>
  ['park', 'pitch', 'garden'].includes(tags(element).leisure) ||
  ['grass', 'recreation_ground', 'meadow'].includes(tags(element).landuse)

const polygonsOf = (test) =>
  data.elements
    .filter(test)
    .map(rings)
    .filter((polygon) => polygon.length > 0)

const water = polygonsOf(isWater)
const roads = { major: [], minor: [], service: [], path: [] }
for (const element of data.elements) {
  const kind = ROAD_KIND[tags(element).highway]
  if (!kind || !element.geometry || tags(element).service === 'parking_aisle') continue
  const path = linePath(element.geometry)
  if (path) roads[kind].push(path)
}
const lakes = data.elements
  .filter((element) => isWater(element) && /Lake$/.test(tags(element).name ?? ''))
  .map((element) => {
    const [x, y] = centroid(rings(element))
    return { text: tags(element).name, x, y }
  })

const quote = (value) => `'${value}'`
const output = `// Generated by scripts/build-pixel-map.mjs from OpenStreetMap data. Do not edit by hand.
// Map data (c) OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright
// OSM data as of ${data.osm3s?.timestamp_osm_base ?? 'unknown'}.

export const PIXEL_MAP = {
  center: [${FRAME.center.join(', ')}] as [number, number],
  width: ${WIDTH},
  height: ${HEIGHT},
  metersPerPixel: ${FRAME.metersPerPixel},
  green: ${quote(cellsToPath(rasterize(polygonsOf(isGreen))))},
  water: ${quote(cellsToPath(rasterize(water)))},
  buildings: ${quote(cellsToPath(rasterize(polygonsOf(isBuilding))))},
  roads: {
${Object.entries(roads)
  .map(([kind, paths]) => `    ${kind}: ${quote(paths.join(''))},`)
  .join('\n')}
  },
  lakes: ${JSON.stringify(lakes).replace(/"/g, "'")} as { text: string; x: number; y: number }[],
}
`
writeFileSync(OUTPUT, output)
console.log(`Wrote ${OUTPUT.pathname} (${Math.round(output.length / 1024)} KB)`)
