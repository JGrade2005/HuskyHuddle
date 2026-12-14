// Turns latitude and longitude into pixel-map coordinates (x right, y down). Used by the map
// generator (scripts/build-pixel-map.mjs) and by CampusMap, so markers line up with buildings.
// A flat projection is accurate enough across a campus about a kilometre wide.

export interface PixelMapFrame {
  center: [number, number]
  width: number
  height: number
  metersPerPixel: number
}

const METERS_PER_DEGREE_LAT = 110574

export function projectToPixelMap(frame: PixelMapFrame, lat: number, lng: number) {
  const metersPerDegreeLng = 111320 * Math.cos((frame.center[0] * Math.PI) / 180)
  return [
    frame.width / 2 + ((lng - frame.center[1]) * metersPerDegreeLng) / frame.metersPerPixel,
    frame.height / 2 - ((lat - frame.center[0]) * METERS_PER_DEGREE_LAT) / frame.metersPerPixel,
  ] as [number, number]
}
