import type { StudyLocation } from '../types/studyGroup'

// Building centers from https://energystats.fo.uconn.edu/led-map.
// These are meeting landmarks, not verified room reservations or entrances.
export const LOCATION_COORDINATES: Record<StudyLocation, [number, number]> = {
  'Homer Babbidge Library': [41.80662213, -72.25177137],
  'Student Union': [41.80710994, -72.25470859],
  'Oak Hall': [41.80767604, -72.25160688],
  'McHugh Hall': [41.80712138, -72.25342337],
  'School of Business': [41.80573419, -72.25350568],
  'Gentry Building': [41.80856519, -72.25384714],
}
