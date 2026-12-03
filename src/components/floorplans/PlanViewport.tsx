import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { forgetLabelWidths, PlanSizeContext } from './fitLabel'

// A floor plan as a fixed map: a window of fixed shape that people zoom and drag the plan around
// in, instead of the plan squeezing to fit. Shared by the floor plan page and the Create Group
// spot picker. Zooming makes the plan itself bigger, so walls, rooms, and tables grow while labels
// and pins keep their size and get more room. Positions inside stay percentages of the plan, so
// clicks, pins, and tables line up at every zoom.

// zoom is 1 when the whole plan fits the window. cx and cy are the point of the plan, as
// fractions of its width and height, shown in the middle of the window.
interface View {
  zoom: number
  cx: number
  cy: number
}

interface Size {
  width: number
  height: number
}

const FIT: View = { zoom: 1, cx: 0.5, cy: 0.5 }
const STEP = 1.5
// A press that moves further than this, in pixels, drags the plan instead of clicking it.
const DRAG = 5
// Arrow keys move the plan by this share of the window.
const PAN = 0.15

function ratio(aspect: string) {
  const [width, height] = aspect.split('/').map(Number)
  return height ? width / height : width
}

// Where the plan sits in the window, in pixels. A plan narrower or shorter than the window is
// centred that way. A bigger one always covers the window, so there is no empty space to drag in.
function layout(view: View, frame: Size, aspect: number) {
  const width = Math.min(frame.width, frame.height * aspect) * view.zoom
  const height = width / aspect
  const place = (size: number, room: number, centre: number) =>
    size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, room / 2 - centre * size))
  return {
    width,
    height,
    left: place(width, frame.width, view.cx),
    top: place(height, frame.height, view.cy),
  }
}

// The view at `zoom` with the plan's top left corner as close to (left, top) as it can go.
function viewAt(zoom: number, left: number, top: number, frame: Size, aspect: number): View {
  const width = Math.min(frame.width, frame.height * aspect) * zoom
  const height = width / aspect
  const wanted = {
    zoom,
    cx: (frame.width / 2 - left) / width,
    cy: (frame.height / 2 - top) / height,
  }
  const box = layout(wanted, frame, aspect)
  return {
    zoom,
    cx: (frame.width / 2 - box.left) / width,
    cy: (frame.height / 2 - box.top) / height,
  }
}

interface Gesture {
  pointers: Map<number, { x: number; y: number }>
  start: View
  // Where the gesture started, in pixels from the window's corner: one pointer, or the middle
  // of two and how far apart they were.
  originX: number
  originY: number
  spread: number
  moved: boolean
}

export default function PlanViewport({
  aspect,
  insetX,
  insetY,
  maxZoom,
  label,
  className = '',
  onKeyDown,
  children,
}: {
  aspect: string
  insetX: number
  insetY: number
  maxZoom: number
  label?: string
  className?: string
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void
  children: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  const [view, setView] = useState<View>(FIT)
  const [dragging, setDragging] = useState(false)
  // Counts web font loads, so room names are measured again in the real font.
  const [fonts, setFonts] = useState(0)
  const gesture = useRef<Gesture | null>(null)
  const shape = ratio(aspect)
  const zoomed = view.zoom > 1

  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      if (width && height) setSize({ width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Zooms from `from` to `zoom`, keeping the plan point under (atX, atY) under (toX, toY).
  // All four are pixels from the window's corner.
  function zoomFrom(from: View, zoom: number, atX: number, atY: number, toX = atX, toY = atY) {
    if (!size) return from
    const next = Math.min(maxZoom, Math.max(1, zoom))
    const box = layout(from, size, shape)
    const width = (box.width / from.zoom) * next
    const height = width / shape
    return viewAt(
      next,
      toX - ((atX - box.left) / box.width) * width,
      toY - ((atY - box.top) / box.height) * height,
      size,
      shape,
    )
  }

  const zoomBy = (factor: number, atX?: number, atY?: number) =>
    setView((current) =>
      zoomFrom(
        current,
        current.zoom * factor,
        atX ?? (size?.width ?? 0) / 2,
        atY ?? (size?.height ?? 0) / 2,
      ),
    )

  // Mouse wheels scroll the page. Ctrl or Cmd with the wheel, and trackpad pinches, zoom.
  // React wheel listeners are passive, so this one is added by hand to stop the page zooming.
  const zoomRef = useRef(zoomBy)
  zoomRef.current = zoomBy
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const box = element.getBoundingClientRect()
      const factor = Math.min(2, Math.max(0.5, Math.exp(-event.deltaY * 0.01)))
      zoomRef.current(factor, event.clientX - box.left, event.clientY - box.top)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  useEffect(() => {
    let live = true
    document.fonts?.ready.then(() => {
      if (!live) return
      forgetLabelWidths()
      setFonts((count) => count + 1)
    })
    return () => {
      live = false
    }
  }, [])

  function begin(current: Gesture, box: DOMRect) {
    const points = [...current.pointers.values()]
    current.start = view
    if (points.length >= 2) {
      const [a, b] = points
      current.originX = (a.x + b.x) / 2 - box.left
      current.originY = (a.y + b.y) / 2 - box.top
      current.spread = Math.hypot(a.x - b.x, a.y - b.y) || 1
    } else if (points.length === 1) {
      current.originX = points[0].x - box.left
      current.originY = points[0].y - box.top
    }
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    // A gesture left over from a pinch, which has no click to clear it, is replaced.
    const current = gesture.current?.pointers.size
      ? gesture.current
      : { pointers: new Map(), start: view, originX: 0, originY: 0, spread: 1, moved: false }
    current.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    // A second finger turns a drag into a pinch, which never ends in a click.
    if (current.pointers.size > 1) current.moved = true
    begin(current, event.currentTarget.getBoundingClientRect())
    gesture.current = current
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current
    if (!size || !current?.pointers.has(event.pointerId)) return
    current.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const box = event.currentTarget.getBoundingClientRect()
    if (current.pointers.size >= 2) {
      const [a, b] = [...current.pointers.values()]
      const spread = Math.hypot(a.x - b.x, a.y - b.y) || 1
      setView(
        zoomFrom(
          current.start,
          current.start.zoom * (spread / current.spread),
          current.originX,
          current.originY,
          (a.x + b.x) / 2 - box.left,
          (a.y + b.y) / 2 - box.top,
        ),
      )
      return
    }
    const dx = event.clientX - box.left - current.originX
    const dy = event.clientY - box.top - current.originY
    if (!current.moved) {
      if (Math.hypot(dx, dy) < DRAG) return
      current.moved = true
      if (current.start.zoom > 1) setDragging(true)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const start = layout(current.start, size, shape)
    setView(viewAt(current.start.zoom, start.left + dx, start.top + dy, size, shape))
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current
    if (!current?.pointers.delete(event.pointerId)) return
    if (current.pointers.size) {
      begin(current, event.currentTarget.getBoundingClientRect())
      return
    }
    setDragging(false)
    // `moved` is kept until the click that follows this release, which it cancels.
    if (!current.moved) gesture.current = null
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-PAN, 0],
      ArrowRight: [PAN, 0],
      ArrowUp: [0, -PAN],
      ArrowDown: [0, PAN],
    }
    if (event.key === '+' || event.key === '=') zoomBy(STEP)
    else if (event.key === '-' || event.key === '_') zoomBy(1 / STEP)
    else if (event.key === '0') setView(FIT)
    else if (moves[event.key] && zoomed && size) {
      const [dx, dy] = moves[event.key]
      setView((current) => {
        const box = layout(current, size, shape)
        return viewAt(
          current.zoom,
          box.left - dx * size.width,
          box.top - dy * size.height,
          size,
          shape,
        )
      })
    } else return
    event.preventDefault()
  }

  const box = size && layout(view, size, shape)
  const grid = `${20 * view.zoom}px`
  // The drawing area inside the plan's margins, which room names fit themselves into.
  const innerWidth = box ? Math.round(box.width * (100 - 2 * insetX)) / 100 : 0
  const innerHeight = box ? Math.round(box.height * (100 - 2 * insetY)) / 100 : 0
  const planSize = useMemo(
    () => (innerWidth ? { width: innerWidth, height: innerHeight, fonts } : null),
    [innerWidth, innerHeight, fonts],
  )
  return (
    // The keys (+, -, 0, and the arrows) work anywhere in the plan or its zoom buttons.
    <div
      className={`hh-plan-view ${className}`}
      role="group"
      aria-label={label}
      onKeyDown={keyDown}
    >
      {/* Dragging and pinching need a pointer. The zoom buttons and keys do the same. */}
      <div
        ref={frame}
        className={`hh-plan ${zoomed ? 'is-zoomed' : ''} ${dragging ? 'is-dragging' : ''}`}
        style={{
          aspectRatio: aspect,
          backgroundSize: `${grid} ${grid}`,
          backgroundPosition: box ? `${box.left}px ${box.top}px` : undefined,
        }}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onClickCapture={(event) => {
          if (!gesture.current?.moved) return
          gesture.current = null
          event.stopPropagation()
          event.preventDefault()
        }}
      >
        <div
          className="hh-plan-stage"
          style={
            box
              ? ({
                  width: `${box.width}px`,
                  height: `${box.height}px`,
                  transform: `translate(${box.left}px, ${box.top}px)`,
                } as CSSProperties)
              : undefined
          }
        >
          <div className="hh-plan-inner" style={{ inset: `${insetY}% ${insetX}%` }}>
            <PlanSizeContext value={planSize}>{children}</PlanSizeContext>
          </div>
        </div>
      </div>
      {/* The zoom buttons sit under the plan rather than on it, because tables fill its corners. */}
      <div className="hh-plan-tools" role="group" aria-label="Zoom the plan">
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in (+)"
          aria-disabled={view.zoom >= maxZoom}
          onClick={() => zoomBy(STEP)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out (-)"
          aria-disabled={!zoomed}
          onClick={() => zoomBy(1 / STEP)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Show the whole plan"
          title="Show the whole plan (0)"
          aria-disabled={!zoomed}
          onClick={() => setView(FIT)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </button>
        <span className="hh-plan-zoom-level">{Math.round(view.zoom * 100)}%</span>
        <span className="hh-plan-zoom-hint">
          {zoomed
            ? 'Drag the plan to move around.'
            : 'Zoom in for small rooms and tables. Ctrl + scroll or pinch also zooms.'}
        </span>
      </div>
    </div>
  )
}
