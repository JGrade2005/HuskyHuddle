import L from 'leaflet'
import type { StudyLocation } from '../types/studyGroup'
import { LOCATION_COORDINATES } from './locations'
import { PIXEL_MAP } from './pixelMapData'
import { projectToPixelMap } from './pixelMapProjection'

// The pixel campus map for CampusMap: an inline SVG drawn from OpenStreetMap data
// (scripts/build-pixel-map.mjs) on a flat Leaflet map, so markers, zoom, and keyboard
// behave the same as on the OpenStreetMap tiles. Colours come from theme variables in CSS.

const ATTRIBUTION =
  'Pixel map from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> data &copy; OpenStreetMap contributors'

const SHORT_NAMES: Partial<Record<StudyLocation, string>> = { 'Oak Hall': 'Herbst Hall' }

export function pixelLatLng(lat: number, lng: number) {
  const [x, y] = projectToPixelMap(PIXEL_MAP, lat, lng)
  return L.latLng(-y, x)
}

function drawing() {
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(namespace, 'svg')
  svg.setAttribute('viewBox', `0 0 ${PIXEL_MAP.width} ${PIXEL_MAP.height}`)
  svg.setAttribute('class', 'hh-pixel-map')
  svg.setAttribute('aria-hidden', 'true')
  const layer = (d: string, className: string) => {
    const path = document.createElementNS(namespace, 'path')
    path.setAttribute('d', d)
    path.setAttribute('class', className)
    svg.append(path)
    return path
  }
  layer(`M0 0H${PIXEL_MAP.width}V${PIXEL_MAP.height}H0Z`, 'hh-px-ground')
  layer(PIXEL_MAP.green, 'hh-px-green')
  layer(PIXEL_MAP.water, 'hh-px-water')
  layer(PIXEL_MAP.roads.path, 'hh-px-road hh-px-path')
  layer(PIXEL_MAP.roads.service, 'hh-px-road hh-px-service')
  layer(PIXEL_MAP.roads.minor, 'hh-px-road hh-px-minor')
  layer(PIXEL_MAP.roads.major, 'hh-px-road hh-px-major')
  layer(PIXEL_MAP.buildings, 'hh-px-shadow').setAttribute('transform', 'translate(3 3)')
  layer(PIXEL_MAP.buildings, 'hh-px-building')
  return svg
}

function label(at: L.LatLng, text: string, kind: 'building' | 'water') {
  const element = document.createElement('span')
  element.className = `hh-pixel-label-text is-${kind}`
  element.textContent = text
  return L.marker(at, {
    icon: L.divIcon({ className: 'hh-pixel-label', html: element, iconSize: [0, 0] }),
    interactive: false,
    keyboard: false,
  })
}

// Names for the study locations in the current list (built-in or from GET /api/locations).
export function pixelLabels(places: { name: string; latitude: number; longitude: number }[]) {
  return L.layerGroup(
    places.map((place) =>
      label(
        pixelLatLng(place.latitude, place.longitude),
        SHORT_NAMES[place.name as StudyLocation] ?? place.name,
        'building',
      ),
    ),
  )
}

export function createPixelMap(element: HTMLElement) {
  const bounds = L.latLngBounds([-PIXEL_MAP.height, 0], [0, PIXEL_MAP.width])
  const map = L.map(element, {
    crs: L.CRS.Simple,
    scrollWheelZoom: false,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    minZoom: -1.5,
    maxZoom: 2,
    maxBounds: bounds,
    maxBoundsViscosity: 1,
  })
  L.svgOverlay(drawing(), bounds, { attribution: ATTRIBUTION, interactive: false }).addTo(map)
  for (const lake of PIXEL_MAP.lakes)
    label(L.latLng(-lake.y, lake.x), lake.text, 'water').addTo(map)
  // Opens on the campus core (the built-in study locations) with some campus around it, like the
  // street map's view.
  const study = L.latLngBounds(
    Object.values(LOCATION_COORDINATES).map(([lat, lng]) => pixelLatLng(lat, lng)),
  ).pad(0.6)
  const reset = () => map.fitBounds(study)
  reset()
  return { map, reset }
}
