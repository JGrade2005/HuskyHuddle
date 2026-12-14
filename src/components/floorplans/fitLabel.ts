import { type CSSProperties, createContext } from 'react'

// Room names on a floor plan shrink to fit inside their room, wrapping at spaces like the browser
// does, and grow back to their normal size as the plan is zoomed in. A name that does not fit
// even at the smallest size is hidden until the plan is zoomed in, so names are never cut off.

export interface PlanSize {
  width: number
  height: number
  // Changes when the web font loads, so labels are measured again.
  fonts: number
}

// The plan's drawing area in pixels, set by PlanViewport. Null before it is measured.
export const PlanSizeContext = createContext<PlanSize | null>(null)

const SMALLEST = 6
const LINE_HEIGHT = 1.15
// Room for small differences between measured and drawn text.
const SLACK = 0.92

const widths = new Map<string, number>()
let measure: CanvasRenderingContext2D | null | undefined

// The width of `text` in em, in the plan's label font.
function em(text: string) {
  const known = widths.get(text)
  if (known !== undefined) return known
  if (measure === undefined)
    measure =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  let width = text.length * 0.6
  if (measure) {
    const family = getComputedStyle(document.documentElement).getPropertyValue('--hh-font')
    measure.font = `600 100px ${family || 'sans-serif'}`
    width = measure.measureText(text).width / 100
  }
  widths.set(text, width)
  return width
}

// Widths measured before the web font loaded are wrong, so they are dropped when it arrives.
export function forgetLabelWidths() {
  widths.clear()
}

function fits(words: number[], space: number, size: number, width: number, height: number) {
  let lines = 1
  let line = 0
  for (const word of words) {
    const length = word * size
    if (length > width) return false
    if (!line) line = length
    else if (line + space * size + length <= width) line += space * size + length
    else {
      lines++
      line = length
    }
  }
  return lines * LINE_HEIGHT * size <= height
}

// The largest font size up to `largest`, in pixels, at which `text` fits a box of the given
// size, or null when it does not fit even at the smallest size.
export function fitLabel(text: string, width: number, height: number, largest: number) {
  const words = text.split(/\s+/).filter(Boolean).map(em)
  const space = em(' ')
  const room = width * SLACK
  if (fits(words, space, largest, room, height)) return largest
  if (!fits(words, space, SMALLEST, room, height)) return null
  let low = SMALLEST
  let high = largest
  while (high - low > 0.1) {
    const middle = (low + high) / 2
    if (fits(words, space, middle, room, height)) low = middle
    else high = middle
  }
  return Math.floor(low * 10) / 10
}

// Inline style for a label in a box given in percent of the plan, less `edge` pixels for borders
// and padding. Vertical text runs along the box's height. Before the plan is measured the
// stylesheet's size is kept.
export function labelStyle(
  plan: PlanSize | null,
  text: string,
  box: { width: number; height: number; vertical?: boolean },
  largest: number,
  edge = 0,
): CSSProperties | undefined {
  if (!plan) return undefined
  const across = (box.width / 100) * plan.width - edge
  const down = (box.height / 100) * plan.height - edge
  const size = box.vertical
    ? fitLabel(text, down, across, largest)
    : fitLabel(text, across, down, largest)
  return size === null ? { display: 'none' } : { fontSize: `${size}px` }
}
