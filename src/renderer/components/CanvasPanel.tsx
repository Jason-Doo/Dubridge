import { useState, useRef, useCallback, useEffect } from 'react'
import CanvasToolOptionsPopup, {
  type ToolForOptions,
  type PencilOptions,
  type MarkerOptions,
  type EraserOptions,
  type TextOptions,
  DEFAULT_PENCIL,
  DEFAULT_MARKER,
  DEFAULT_ERASER,
  DEFAULT_TEXT,
} from './CanvasToolOptionsPopup'

type Tool = 'hand' | 'pencil' | 'marker' | 'eraser' | 'text' | 'image'

interface Point {
  x: number
  y: number
}

interface PencilStroke {
  id: string
  type: 'pencil'
  points: Point[]
  strokeWidth?: number
  color?: string
}

interface MarkerStroke {
  id: string
  type: 'marker'
  points: Point[]
  strokeWidth?: number
  color?: string
}

interface TextBox {
  id: string
  type: 'text'
  x: number
  y: number
  text: string
  width: number
  height: number
  font?: string
  fontSize?: number
  color?: string
}

interface ImageObject {
  id: string
  type: 'image'
  x: number
  y: number
  width: number
  height: number
  src: string
}

type TextObject = TextBox
type CanvasObject = PencilStroke | MarkerStroke | TextBox | ImageObject

const MIN_ZOOM = 0.25
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25
const MAX_UNDO = 20

const STORAGE_OBJECTS = 'dubridge_canvas_objects'
const STORAGE_UNDO = 'dubridge_canvas_undo'
const STORAGE_REDO = 'dubridge_canvas_redo'
const STORAGE_TOOL_OPTIONS = 'dubridge_canvas_tool_options'

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key)
    if (s) return JSON.parse(s) as T
  } catch {}
  return fallback
}

function saveToStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

function getSvgPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point {
  const pt = svg.createSVGPoint()
  pt.x = clientX
  pt.y = clientY
  const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())
  return { x: svgP.x, y: svgP.y }
}

function pathFromPoints(points: Point[]): string {
  if (points.length < 2) return ''
  return `M ${points[0].x} ${points[0].y} ` + points.slice(1).map((p) => `L ${p.x} ${p.y}`).join(' ')
}

function generateId(): string {
  return `obj-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

interface CanvasPanelProps {
  viewMode?: 'split' | 'full'
}

export default function CanvasPanel({ viewMode = 'split' }: CanvasPanelProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const contentRef = useRef<SVGGElement>(null)
  const [tool, setTool] = useState<Tool | null>('pencil')
  const [zoom, setZoom] = useState(1)
  const [zoomInput, setZoomInput] = useState('100')
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [objects, setObjects] = useState<CanvasObject[]>(() =>
    loadFromStorage<CanvasObject[]>(STORAGE_OBJECTS, [])
  )
  const [undoStack, setUndoStack] = useState<CanvasObject[][]>(() => {
    const loaded = loadFromStorage<CanvasObject[][]>(STORAGE_UNDO, [])
    return Array.isArray(loaded) ? loaded.slice(-MAX_UNDO) : []
  })
  const [redoStack, setRedoStack] = useState<CanvasObject[][]>(() => {
    const loaded = loadFromStorage<CanvasObject[][]>(STORAGE_REDO, [])
    return Array.isArray(loaded) ? loaded.slice(-MAX_UNDO) : []
  })
  const objectsRef = useRef(objects)
  objectsRef.current = objects

  const [spacePressed, setSpacePressed] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const [currentStroke, setCurrentStroke] = useState<Point[]>([])
  const [currentStrokeId, setCurrentStrokeId] = useState<string | null>(null)
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null)
  const dragTextStartRef = useRef<{ worldX: number; worldY: number; objX: number; objY: number } | null>(null)
  const hasDraggedTextRef = useRef(false)
  const draggingImageIdRef = useRef<string | null>(null)
  const dragImageStartRef = useRef<{ worldX: number; worldY: number; objX: number; objY: number } | null>(null)
  const dragImageOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 })
  const hasDraggedImageRef = useRef(false)
  const [draggingStrokeId, setDraggingStrokeId] = useState<string | null>(null)
  const dragStrokeStartRef = useRef<{ worldX: number; worldY: number; points: Point[] } | null>(null)
  const hasDraggedStrokeRef = useRef(false)
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null)
  const [resizingImageId, setResizingImageId] = useState<string | null>(null)
  const resizeHandleRef = useRef<'nw' | 'ne' | 'sw' | 'se' | null>(null)
  const resizeStartRef = useRef<{ worldX: number; worldY: number; objX: number; objY: number; objW: number; objH: number } | null>(null)
  const hasSavedUndoForTextEditRef = useRef(false)
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 })
  const textInputRef = useRef<HTMLInputElement>(null)
  const textMeasureRef = useRef<HTMLSpanElement>(null)
  const imageFileInputRef = useRef<HTMLInputElement>(null)
  const pendingImageInsertRef = useRef<{ x: number; y: number } | null>(null)

  const [toolOptionsOpen, setToolOptionsOpen] = useState(false)
  const [toolOptionsPosition, setToolOptionsPosition] = useState({ x: 0, y: 0 })
  const [toolOptionsFor, setToolOptionsFor] = useState<ToolForOptions | null>(null)
  const [pencilOptions, setPencilOptions] = useState<PencilOptions>(() =>
    loadFromStorage<PencilOptions>(STORAGE_TOOL_OPTIONS + '_pencil', DEFAULT_PENCIL)
  )
  const [markerOptions, setMarkerOptions] = useState<MarkerOptions>(() =>
    loadFromStorage<MarkerOptions>(STORAGE_TOOL_OPTIONS + '_marker', DEFAULT_MARKER)
  )
  const [eraserOptions, setEraserOptions] = useState<EraserOptions>(() =>
    loadFromStorage<EraserOptions>(STORAGE_TOOL_OPTIONS + '_eraser', DEFAULT_ERASER)
  )
  const [textOptions, setTextOptions] = useState<TextOptions>(() =>
    loadFromStorage<TextOptions>(STORAGE_TOOL_OPTIONS + '_text', DEFAULT_TEXT)
  )

  useEffect(() => {
    saveToStorage(STORAGE_TOOL_OPTIONS + '_pencil', pencilOptions)
    saveToStorage(STORAGE_TOOL_OPTIONS + '_marker', markerOptions)
    saveToStorage(STORAGE_TOOL_OPTIONS + '_eraser', eraserOptions)
    saveToStorage(STORAGE_TOOL_OPTIONS + '_text', textOptions)
  }, [pencilOptions, markerOptions, eraserOptions, textOptions])

  const effectiveTool = spacePressed ? 'hand' : tool

  const worldToScreen = useCallback(
    (wx: number, wy: number) => ({
      x: wx * zoom + pan.x,
      y: wy * zoom + pan.y,
    }),
    [zoom, pan]
  )

  const screenToWorld = useCallback(
    (sx: number, sy: number) => ({
      x: (sx - pan.x) / zoom,
      y: (sy - pan.y) / zoom,
    }),
    [zoom, pan]
  )

  const syncZoomInput = useCallback(() => {
    setZoomInput(`${Math.round(zoom * 100)}`)
  }, [zoom])

  useEffect(() => {
    syncZoomInput()
  }, [zoom, syncZoomInput])

  useEffect(() => {
    saveToStorage(STORAGE_OBJECTS, objects)
    saveToStorage(STORAGE_UNDO, undoStack)
    saveToStorage(STORAGE_REDO, redoStack)
  }, [objects, undoStack, redoStack])

  const saveToUndo = useCallback(() => {
    const stateToSave = JSON.parse(JSON.stringify(objectsRef.current)) as CanvasObject[]
    setUndoStack((u) => {
      const next = [...u, stateToSave]
      return next.slice(-MAX_UNDO)
    })
    setRedoStack([])
  }, [])

  useEffect(() => {
    hasSavedUndoForTextEditRef.current = false
  }, [editingTextId])

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return
    const prev = undoStack[undoStack.length - 1]
    setRedoStack((r) => [...r, JSON.parse(JSON.stringify(objectsRef.current))])
    setUndoStack((u) => u.slice(0, -1))
    setObjects(JSON.parse(JSON.stringify(prev)) as CanvasObject[])
    setEditingTextId(null)
    setDraggingTextId(null)
  }, [undoStack.length])

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return
    const next = redoStack[redoStack.length - 1]
    setUndoStack((u) => [...u, JSON.parse(JSON.stringify(objectsRef.current))].slice(-MAX_UNDO))
    setRedoStack((r) => r.slice(0, -1))
    setObjects(JSON.parse(JSON.stringify(next)) as CanvasObject[])
    setEditingTextId(null)
    setDraggingTextId(null)
  }, [redoStack.length])

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))
  }, [])

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))
  }, [])

  const handleZoomInputChange = (value: string) => {
    setZoomInput(value)
    const num = parseInt(value.replace(/\D/g, ''), 10)
    if (!isNaN(num) && num >= 25 && num <= 400) {
      setZoom(num / 100)
    }
  }

  const handleZoomInputBlur = () => {
    syncZoomInput()
  }

  const handleFitToScreen = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const getWorldPoint = useCallback(
    (e: React.MouseEvent) => {
      if (!svgRef.current) return { x: 0, y: 0 }
      const pt = getSvgPoint(svgRef.current, e.clientX, e.clientY)
      return screenToWorld(pt.x, pt.y)
    },
    [screenToWorld]
  )

  const findObjectAt = useCallback(
    (wx: number, wy: number): CanvasObject | null => {
      const strokeThreshold = eraserOptions.eraserSize / zoom
      for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i]
        if (obj.type === 'text' || obj.type === 'image') {
          if (wx >= obj.x && wx <= obj.x + obj.width && wy >= obj.y && wy <= obj.y + obj.height) {
            return obj
          }
        } else {
          const pts = obj.points
          for (let j = 0; j < pts.length - 1; j++) {
            const p1 = pts[j]
            const p2 = pts[j + 1]
            const dist = distToSegment(wx, wy, p1.x, p1.y, p2.x, p2.y)
            if (dist < strokeThreshold) return obj
          }
        }
      }
      return null
    },
    [objects, zoom, eraserOptions.eraserSize]
  )

  const RESIZE_HANDLE_SIZE = 10
function getResizeHandleAt(wx: number, wy: number, img: ImageObject): 'nw' | 'ne' | 'sw' | 'se' | null {
  const { x, y, width: w, height: h } = img
  const hs = RESIZE_HANDLE_SIZE
  if (wx >= x - hs && wx <= x + hs && wy >= y - hs && wy <= y + hs) return 'nw'
  if (wx >= x + w - hs && wx <= x + w + hs && wy >= y - hs && wy <= y + hs) return 'ne'
  if (wx >= x - hs && wx <= x + hs && wy >= y + h - hs && wy <= y + h + hs) return 'sw'
  if (wx >= x + w - hs && wx <= x + w + hs && wy >= y + h - hs && wy <= y + h + hs) return 'se'
  return null
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    if (len === 0) return Math.hypot(px - x1, py - y1)
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (len * len)))
    const projX = x1 + t * dx
    const projY = y1 + t * dy
    return Math.hypot(px - projX, py - projY)
  }

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return
      const world = getWorldPoint(e)

      if (effectiveTool === 'hand') {
        const hit = findObjectAt(world.x, world.y)
        if (hit?.type === 'pencil' || hit?.type === 'marker') {
          setDraggingStrokeId(hit.id)
          dragStrokeStartRef.current = {
            worldX: world.x,
            worldY: world.y,
            points: JSON.parse(JSON.stringify((hit as PencilStroke | MarkerStroke).points))
          }
          hasDraggedStrokeRef.current = false
          return
        }
        if (hit?.type === 'image') {
          const handle = getResizeHandleAt(world.x, world.y, hit)
          if (handle && selectedImageId === hit.id) {
            saveToUndo()
            setResizingImageId(hit.id)
            resizeHandleRef.current = handle
            resizeStartRef.current = {
              worldX: world.x,
              worldY: world.y,
              objX: hit.x,
              objY: hit.y,
              objW: hit.width,
              objH: hit.height,
            }
          } else {
            draggingImageIdRef.current = hit.id
            dragImageStartRef.current = { worldX: world.x, worldY: world.y, objX: hit.x, objY: hit.y }
            hasDraggedImageRef.current = false
            const el = contentRef.current?.querySelector(`[data-image-id="${hit.id}"]`) as SVGGElement | null
            if (el) el.style.pointerEvents = 'none'
            canvasRef.current && (canvasRef.current.style.cursor = 'grabbing')
          }
        } else {
          setSelectedImageId(null)
          setIsPanning(true)
          panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
        }
        return
      }

      if (effectiveTool === 'eraser') {
        const hit = findObjectAt(world.x, world.y)
        if (hit) {
          saveToUndo()
          setObjects((prev) => prev.filter((o) => o.id !== hit.id))
          if (hit.type === 'image') setSelectedImageId((s) => (s === hit.id ? null : s))
        }
        return
      }

      if (effectiveTool === 'image') {
        const hit = findObjectAt(world.x, world.y)
        if (hit?.type === 'image') {
          draggingImageIdRef.current = hit.id
          dragImageStartRef.current = { worldX: world.x, worldY: world.y, objX: hit.x, objY: hit.y }
          hasDraggedImageRef.current = false
          const el = contentRef.current?.querySelector(`[data-image-id="${hit.id}"]`) as SVGGElement | null
          if (el) el.style.pointerEvents = 'none'
          canvasRef.current && (canvasRef.current.style.cursor = 'grabbing')
          return
        }
        setSelectedImageId(null)
        pendingImageInsertRef.current = { x: world.x, y: world.y }
        imageFileInputRef.current?.click()
        return
      }

      if (effectiveTool === 'text') {
        setSelectedImageId(null)
        const hit = findObjectAt(world.x, world.y)
        if (hit?.type === 'text') {
          setDraggingTextId(hit.id)
          dragTextStartRef.current = { worldX: world.x, worldY: world.y, objX: hit.x, objY: hit.y }
          hasDraggedTextRef.current = false
          return
        }
        saveToUndo()
        const id = generateId()
        const minW = 60
        const minH = 24
        setObjects((prev) => [
          ...prev,
          { id, type: 'text', x: world.x, y: world.y, text: '', width: minW, height: minH, font: textOptions.font, fontSize: textOptions.fontSize, color: textOptions.textColor },
        ])
        setEditingTextId(id)
        setEditingText('')
        setTimeout(() => textInputRef.current?.focus(), 0)
        return
      }

      if (effectiveTool === 'pencil' || effectiveTool === 'marker') {
        setSelectedImageId(null)
        setIsDrawing(true)
        const id = generateId()
        setCurrentStrokeId(id)
        setCurrentStroke([world])
      }
    },
    [effectiveTool, getWorldPoint, pan, findObjectAt, saveToUndo, textOptions, selectedImageId]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (isPanning) {
        const dx = e.clientX - panStartRef.current.x
        const dy = e.clientY - panStartRef.current.y
        setPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy })
        return
      }

      if (draggingStrokeId && dragStrokeStartRef.current) {
        const world = getWorldPoint(e)
        const dx = world.x - dragStrokeStartRef.current.worldX
        const dy = world.y - dragStrokeStartRef.current.worldY
        if (Math.hypot(dx, dy) > 3) {
          if (!hasDraggedStrokeRef.current) {
            saveToUndo()
            hasDraggedStrokeRef.current = true
          }
        }
        if (hasDraggedStrokeRef.current) {
          const start = dragStrokeStartRef.current
          const newPoints = start.points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
          setObjects((prev) =>
            prev.map((o) =>
              (o.type === 'pencil' || o.type === 'marker') && o.id === draggingStrokeId
                ? { ...o, points: newPoints }
                : o
            )
          )
          dragStrokeStartRef.current = { worldX: world.x, worldY: world.y, points: newPoints }
        }
        return
      }

      if (draggingTextId && dragTextStartRef.current) {
        const world = getWorldPoint(e)
        const dx = world.x - dragTextStartRef.current.worldX
        const dy = world.y - dragTextStartRef.current.worldY
        if (Math.hypot(dx, dy) > 3) {
          if (!hasDraggedTextRef.current) {
            saveToUndo()
            hasDraggedTextRef.current = true
          }
        }
        if (hasDraggedTextRef.current) {
          setObjects((prev) =>
            prev.map((o) =>
              o.type === 'text' && o.id === draggingTextId
                ? { ...o, x: dragTextStartRef.current!.objX + dx, y: dragTextStartRef.current!.objY + dy }
                : o
            )
          )
          dragTextStartRef.current = {
            worldX: world.x,
            worldY: world.y,
            objX: dragTextStartRef.current.objX + dx,
            objY: dragTextStartRef.current.objY + dy,
          }
        }
        return
      }

      if (draggingImageIdRef.current && dragImageStartRef.current) {
        const world = getWorldPoint(e)
        const dx = world.x - dragImageStartRef.current.worldX
        const dy = world.y - dragImageStartRef.current.worldY
        if (Math.hypot(dx, dy) > 3) {
          if (!hasDraggedImageRef.current) {
            saveToUndo()
            hasDraggedImageRef.current = true
          }
        }
        if (hasDraggedImageRef.current) {
          dragImageOffsetRef.current = { dx, dy }
          const el = contentRef.current?.querySelector(`[data-image-id="${draggingImageIdRef.current}"]`) as SVGGElement | null
          if (el) el.setAttribute('transform', `translate(${dx}, ${dy})`)
        }
        return
      }

      if (resizingImageId && resizeStartRef.current && resizeHandleRef.current) {
        const world = getWorldPoint(e)
        const start = resizeStartRef.current
        const handle = resizeHandleRef.current
        const dw = world.x - start.worldX
        const dh = world.y - start.worldY
        let newX = start.objX
        let newY = start.objY
        let newW = start.objW
        let newH = start.objH
        if (handle === 'se') {
          newW = Math.max(30, start.objW + dw)
          newH = Math.max(20, start.objH + dh)
        } else if (handle === 'sw') {
          newX = start.objX + dw
          newW = Math.max(30, start.objW - dw)
          newH = Math.max(20, start.objH + dh)
        } else if (handle === 'ne') {
          newY = start.objY + dh
          newW = Math.max(30, start.objW + dw)
          newH = Math.max(20, start.objH - dh)
        } else if (handle === 'nw') {
          newX = start.objX + dw
          newY = start.objY + dh
          newW = Math.max(30, start.objW - dw)
          newH = Math.max(20, start.objH - dh)
        }
        setObjects((prev) =>
          prev.map((o) =>
            o.type === 'image' && o.id === resizingImageId ? { ...o, x: newX, y: newY, width: newW, height: newH } : o
          )
        )
        resizeStartRef.current = { ...start, objX: newX, objY: newY, objW: newW, objH: newH, worldX: world.x, worldY: world.y }
        return
      }

      if (isDrawing && (effectiveTool === 'pencil' || effectiveTool === 'marker')) {
        const world = getWorldPoint(e)
        setCurrentStroke((prev) => [...prev, world])
      }
    },
    [isPanning, isDrawing, effectiveTool, getWorldPoint, draggingTextId, draggingStrokeId, resizingImageId, saveToUndo]
  )

  const handleMouseUp = useCallback(() => {
    if (isPanning) {
      setIsPanning(false)
      return
    }

    if (resizingImageId) {
      setResizingImageId(null)
      resizeHandleRef.current = null
      resizeStartRef.current = null
      return
    }

    if (draggingStrokeId) {
      setDraggingStrokeId(null)
      dragStrokeStartRef.current = null
      return
    }

    if (draggingImageIdRef.current) {
      const id = draggingImageIdRef.current
      const el = contentRef.current?.querySelector(`[data-image-id="${id}"]`) as SVGGElement | null
      if (el) {
        el.removeAttribute('transform')
        el.style.pointerEvents = ''
      }
      if (canvasRef.current) canvasRef.current.style.cursor = ''
      if (hasDraggedImageRef.current && dragImageStartRef.current) {
        const start = dragImageStartRef.current
        const { dx, dy } = dragImageOffsetRef.current
        setObjects((prev) =>
          prev.map((o) =>
            o.type === 'image' && o.id === id ? { ...o, x: start.objX + dx, y: start.objY + dy } : o
          )
        )
      } else if (!hasDraggedImageRef.current) {
        setSelectedImageId(id)
      }
      draggingImageIdRef.current = null
      dragImageStartRef.current = null
      return
    }

    if (draggingTextId) {
      if (!hasDraggedTextRef.current) {
        setEditingTextId(draggingTextId)
        const obj = objects.find((o) => o.type === 'text' && o.id === draggingTextId)
        if (obj) setEditingText(obj.text)
        setTimeout(() => textInputRef.current?.focus(), 0)
      }
      setDraggingTextId(null)
      dragTextStartRef.current = null
      return
    }

    if (isDrawing && currentStrokeId) {
      if (currentStroke.length > 1) {
        saveToUndo()
        const type = effectiveTool as 'pencil' | 'marker'
        setObjects((prev) => [
          ...prev,
          type === 'pencil'
            ? { id: currentStrokeId, type: 'pencil', points: [...currentStroke], strokeWidth: pencilOptions.brushSize, color: pencilOptions.brushColor }
            : { id: currentStrokeId, type: 'marker', points: [...currentStroke], strokeWidth: markerOptions.markerSize, color: markerOptions.markerColor },
        ])
      }
      setCurrentStroke([])
      setCurrentStrokeId(null)
      setIsDrawing(false)
    }
  }, [isPanning, isDrawing, currentStrokeId, currentStroke, effectiveTool, draggingTextId, draggingStrokeId, resizingImageId, objects, saveToUndo, pencilOptions, markerOptions])

  const canvasRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        if (e.deltaY < 0) handleZoomIn()
        else handleZoomOut()
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [handleZoomIn, handleZoomOut])

  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement
      return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || (el as HTMLElement)?.isContentEditable
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isInputFocused()) {
        e.preventDefault()
        setSpacePressed(true)
      }
      if ((e.ctrlKey || e.metaKey) && !isInputFocused()) {
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault()
          if (e.shiftKey) handleRedo()
          else handleUndo()
        } else if (e.key === 'y' || e.key === 'Y') {
          e.preventDefault()
          handleRedo()
        }
      }
      if (!isInputFocused() && (e.key === 'Delete' || e.key === 'Backspace')) {
        if (selectedImageId) {
          e.preventDefault()
          saveToUndo()
          setObjects((prev) => prev.filter((o) => !(o.type === 'image' && o.id === selectedImageId)))
          setSelectedImageId(null)
        }
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        setSpacePressed(false)
        setIsPanning(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [handleUndo, handleRedo, selectedImageId, saveToUndo])

  const getPastePosition = useCallback(() => {
    const canvas = canvasRef.current
    const svg = svgRef.current
    if (!canvas || !svg) return { x: 100, y: 100 }
    const rect = canvas.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const pt = getSvgPoint(svg, cx, cy)
    return screenToWorld(pt.x, pt.y)
  }, [screenToWorld])

  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement
      return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || (el as HTMLElement)?.isContentEditable
    }
    const onPaste = (e: ClipboardEvent) => {
      if (!e.clipboardData || isInputFocused()) return
      e.preventDefault()
      setTool(null)
      const pos = getPastePosition()
      const text = e.clipboardData.getData('text/plain')
      if (text.trim()) {
        saveToUndo()
        const id = generateId()
        const w = Math.max(60, Math.min(400, text.length * 9 + 24))
        const h = 24
        setObjects((prev) => [
          ...prev,
          {
            id,
            type: 'text',
            x: pos.x - w / 2,
            y: pos.y - h / 2,
            text: text.trim(),
            width: w,
            height: h,
            font: textOptions.font,
            fontSize: textOptions.fontSize,
            color: textOptions.textColor,
          },
        ])
        setEditingTextId(id)
        setEditingText(text.trim())
        setTimeout(() => textInputRef.current?.focus(), 0)
        return
      }
      for (const item of e.clipboardData.items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile()
          if (!blob) continue
          const reader = new FileReader()
          reader.onload = () => {
            const src = reader.result as string
            const img = new Image()
            img.onload = () => {
              saveToUndo()
              const id = generateId()
              const maxDim = 300
              let w = img.width
              let h = img.height
              if (w > maxDim || h > maxDim) {
                const scale = maxDim / Math.max(w, h)
                w = Math.round(w * scale)
                h = Math.round(h * scale)
              }
              setObjects((prev) => [
                ...prev,
                { id, type: 'image', x: pos.x - w / 2, y: pos.y - h / 2, width: w, height: h, src },
              ])
            }
            img.src = src
          }
          reader.readAsDataURL(blob)
          e.preventDefault()
          return
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [getPastePosition, saveToUndo, textOptions])

  const measureTextWidth = useCallback((text: string, font?: string, fontSize?: number) => {
    if (!textMeasureRef.current) return Math.max(60, text.length * 9 + 24)
    const span = textMeasureRef.current
    span.textContent = text || '\u00A0'
    span.style.fontFamily = font ?? textOptions.font
    span.style.fontSize = `${fontSize ?? textOptions.fontSize}px`
    return Math.max(60, span.offsetWidth + 24)
  }, [textOptions.font, textOptions.fontSize])

  const handleTextChange = (id: string, text: string) => {
    setEditingText(text)
    const obj = objects.find((o) => o.type === 'text' && o.id === id)
    if (obj && text !== obj.text && !hasSavedUndoForTextEditRef.current) {
      saveToUndo()
      hasSavedUndoForTextEditRef.current = true
    }
    const font = obj?.font ?? textOptions.font
    const fontSize = obj?.fontSize ?? textOptions.fontSize
    const w = measureTextWidth(text, font, fontSize)
    setObjects((prev) =>
      prev.map((o) => (o.type === 'text' && o.id === id ? { ...o, text, width: w } : o))
    )
  }

  const handleTextBlur = () => {
    // 새 텍스트박스 생성/전환 시 focus가 다른 텍스트 input으로 이동하면 blur에서 바로 null 하면 안 됨
    setTimeout(() => {
      if (document.activeElement !== textInputRef.current) {
        setEditingTextId(null)
      }
    }, 0)
  }

  const handleTextKeyDown = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      textInputRef.current?.blur()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      textInputRef.current?.blur()
      setEditingTextId(null)
      setTool(null)
    }
  }

  const handleImageFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      const pos = pendingImageInsertRef.current
      e.target.value = ''
      pendingImageInsertRef.current = null
      if (!file || !pos || !file.type.startsWith('image/')) return
      const reader = new FileReader()
      reader.onload = () => {
        const src = reader.result as string
        const img = new Image()
        img.onload = () => {
          saveToUndo()
          const id = generateId()
          const maxDim = 300
          let w = img.width
          let h = img.height
          if (w > maxDim || h > maxDim) {
            const scale = maxDim / Math.max(w, h)
            w = Math.round(w * scale)
            h = Math.round(h * scale)
          }
          setObjects((prev) => [
            ...prev,
            { id, type: 'image', x: pos.x - w / 2, y: pos.y - h / 2, width: w, height: h, src },
          ])
        }
        img.src = src
      }
      reader.readAsDataURL(file)
    },
    [saveToUndo]
  )

  const clearCanvas = useCallback(() => {
    saveToUndo()
    setObjects([])
    setEditingTextId(null)
    setEditingText('')
    setDraggingTextId(null)
  }, [saveToUndo])

  const ToolButton = ({
    t,
    icon,
    title,
  }: {
    t: Tool
    icon: React.ReactNode
    title: string
  }) => (
    <button
      type="button"
      onClick={(e) => {
        if (t === 'eraser' && e.shiftKey) {
          clearCanvas()
          setTool('eraser')
        } else {
          setTool((prev) => (prev === t ? null : t))
        }
      }}
      className={`icon-fixed-36 flex items-center justify-center rounded-lg transition-colors ${
        tool === t && !spacePressed ? 'bg-primary/20 text-primary' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      }`}
      title={title}
    >
      {icon}
    </button>
  )

  return (
    <div className="flex h-full overflow-hidden bg-surface-bg">
      {/* 좌측 고정 툴바 */}
      <div className="w-12 shrink-0 flex flex-col items-center py-3 gap-1 bg-white border-r border-gray-200 shadow-sm">
        <ToolButton
          t="hand"
          title="손바닥 (이동)"
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
              <path d="M21.4874 17.1751V5.70005C21.4874 4.50005 20.4374 3.56255 19.1624 3.56255C18.9374 3.56255 18.7124 3.60005 18.5249 3.63755V3.18755C18.5249 1.98755 17.4749 1.05005 16.1999 1.05005C15.7499 1.05005 15.2999 1.16255 14.9624 1.38755C14.5499 0.937549 13.9124 0.675049 13.2374 0.675049C12.2624 0.675049 11.3999 1.23755 11.0624 2.02505C10.7999 1.91255 10.5374 1.87505 10.2374 1.87505C8.9624 1.87505 7.9124 2.85005 7.9124 4.01255V12.1125L7.4249 11.5126C6.5624 10.3876 4.9874 10.0125 3.7499 10.6875C3.1499 11.025 2.6999 11.5876 2.5499 12.2626C2.3999 12.9376 2.5499 13.6501 2.9999 14.2501L6.3749 18.7126C6.5624 18.9376 6.7124 19.2001 6.8999 19.4251C7.4249 20.1751 7.9874 21.0001 8.7749 21.6376C10.2749 22.8751 12.2999 23.3251 14.2124 23.3251C15.1499 23.3251 16.0124 23.2126 16.8374 23.0626C21.5249 22.0501 21.5249 18.5251 21.4874 17.1751ZM16.4624 21.4125C14.5124 21.8251 11.5874 21.8251 9.8624 20.3626C9.2624 19.8376 8.7749 19.1626 8.2874 18.4501C8.0999 18.1876 7.9124 17.925 7.7249 17.6625L4.3499 13.2001C4.1999 13.0126 4.1624 12.7875 4.1999 12.6C4.2374 12.4125 4.3499 12.2626 4.5374 12.1501C5.0249 11.8876 5.7374 12.0751 6.0749 12.5251L6.1124 12.5625L8.1374 14.9626C8.3624 15.2251 8.7374 15.3375 9.0749 15.225C9.4124 15.1125 9.6374 14.7751 9.6374 14.4376V4.01255C9.6374 3.78755 9.9374 3.56255 10.2749 3.56255C10.6124 3.56255 10.9124 3.78755 10.9124 4.01255V10.6125C10.9124 11.0625 11.2874 11.475 11.7749 11.475C12.2624 11.475 12.5999 11.1 12.5999 10.6125V2.77505C12.5999 2.51255 12.8999 2.32505 13.2374 2.32505C13.5749 2.32505 13.8749 2.55005 13.8749 2.81255V10.9125C13.8749 11.3626 14.2499 11.7751 14.7374 11.7751C15.2249 11.7751 15.5999 11.4 15.5999 10.9125V3.18755C15.5999 2.96255 15.8999 2.73755 16.2374 2.73755C16.5749 2.73755 16.8749 2.96255 16.8749 3.18755V11.6625C16.8749 12.1126 17.2499 12.5251 17.7374 12.5251C18.2249 12.5251 18.5999 12.15 18.5999 11.6625V5.66255C18.6374 5.43755 18.8999 5.25005 19.2374 5.25005C19.5749 5.25005 19.8749 5.47505 19.8749 5.70005V17.0625V17.2126C19.8374 18.9001 19.5749 20.7375 16.4624 21.4125Z" fill="currentColor" />
            </svg>
          }
        />
        <ToolButton
          t="pencil"
          title="연필"
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
              <path d="M4 20.0001H8L18.5 9.50006C18.7626 9.23741 18.971 8.92561 19.1131 8.58245C19.2553 8.23929 19.3284 7.87149 19.3284 7.50006C19.3284 7.12862 19.2553 6.76083 19.1131 6.41767C18.971 6.07451 18.7626 5.7627 18.5 5.50006C18.2374 5.23741 17.9256 5.02907 17.5824 4.88693C17.2392 4.74479 16.8714 4.67163 16.5 4.67163C16.1286 4.67163 15.7608 4.74479 15.4176 4.88693C15.0744 5.02907 14.7626 5.23741 14.5 5.50006L4 16.0001V20.0001Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M13.5 6.5L17.5 10.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
        />
        <ToolButton
          t="marker"
          title="마커"
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
              <path d="M17.7188 2.29688L17.1797 2.76562L5.67188 12.75L5.29688 13.1016L5.48438 13.5938C5.48438 13.5938 6.32812 15.8438 4.71094 17.4609V17.4844L4.6875 17.5078L4.57031 17.6484L4.47656 17.7422L1.5 20.6484L5.53125 21.75L7.07812 20.2031L7.24219 20.0625L7.26562 20.0391H7.28906C8.90625 18.4219 11.1562 19.2656 11.1562 19.2656L11.6484 19.4531L12 19.0781L21.9844 7.57031L22.4531 7.03125L17.7188 2.29688ZM17.625 4.35938L20.3906 7.125L13.8281 14.6719L10.0781 10.9219L17.625 4.35938ZM8.95312 11.9062L12.8438 15.7969L11.3906 17.4844L7.26562 13.3594L8.95312 11.9062ZM7.17188 15.375L9.375 17.5781C8.44336 17.6133 7.31543 17.9062 6.25781 18.9375C6.24316 18.9521 6.22559 18.9463 6.21094 18.9609L6.02344 19.125L5.625 18.7266L5.78906 18.5391L5.8125 18.4922C6.84375 17.4346 7.13672 16.3066 7.17188 15.375Z" fill="currentColor" />
            </svg>
          }
        />
        <ToolButton
          t="eraser"
          title="지우개 (Shift+클릭: 전체 초기화)"
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
              <path d="M6.99995 21L2.69995 16.7C1.69995 15.7 1.69995 14.2 2.69995 13.3L12.3 3.69995C13.3 2.69995 14.8 2.69995 15.7 3.69995L21.2999 9.29995C22.2999 10.3 22.2999 11.8 21.2999 12.7L13 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M22 21H7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5 11L14 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
        />
        <ToolButton
          t="text"
          title="텍스트"
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
              <path d="M4 7V4H20V7M9 20H15M12 4V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
        />
        <ToolButton
          t="image"
          title="이미지"
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
              <path
                d="M5 21H19C20.1046 21 21 20.1046 21 19V5C21 3.89543 20.1046 3 19 3H5C3.89543 3 3 3.89543 3 5V19C3 20.1046 3.89543 21 5 21ZM5 21L16 10L21 15M10 8.5C10 9.32843 9.32843 10 8.5 10C7.67157 10 7 9.32843 7 8.5C7 7.67157 7.67157 7 8.5 7C9.32843 7 10 7.67157 10 8.5Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          }
        />
        <input
          ref={imageFileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImageFileSelect}
        />
        <div className="w-6 h-px bg-gray-200 my-2" />
        <button
          type="button"
          onClick={handleZoomIn}
          className="icon-fixed-36 flex items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
          title="확대"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
            <line x1="11" y1="8" x2="11" y2="14" />
            <line x1="8" y1="11" x2="14" y2="11" />
          </svg>
        </button>
        <div className="flex items-center gap-0.5">
          <input
            type="text"
            value={zoomInput}
            onChange={(e) => handleZoomInputChange(e.target.value)}
            onBlur={handleZoomInputBlur}
            className="w-9 h-7 text-xs text-center border border-gray-200 rounded px-0.5 focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary"
          />
        </div>
        <button
          type="button"
          onClick={handleZoomOut}
          className="icon-fixed-36 flex items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors -mt-1"
          title="축소"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
            <line x1="8" y1="11" x2="14" y2="11" />
          </svg>
        </button>
        <button
          type="button"
          onClick={handleFitToScreen}
          className="icon-fixed-36 flex items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors mt-1"
          title="화면맞추기"
        >
          <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
            <path d="M6.83333 1H3.33333C2.71449 1 2.121 1.24583 1.68342 1.68342C1.24583 2.121 1 2.71449 1 3.33333V6.83333M22 6.83333V3.33333C22 2.71449 21.7542 2.121 21.3166 1.68342C20.879 1.24583 20.2855 1 19.6667 1H16.1667M16.1667 22H19.6667C20.2855 22 20.879 21.7542 21.3166 21.3166C21.7542 20.879 22 20.2855 22 19.6667V16.1667M1 16.1667V19.6667C1 20.2855 1.24583 20.879 1.68342 21.3166C2.121 21.7542 2.71449 22 3.33333 22H6.83333" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="w-6 h-px bg-gray-200 my-2" />
        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className="icon-fixed-36 flex items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          title="되돌리기 (Ctrl+Z)"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
            <path d="M3 13C3 18 7 22 12 22C17 22 21 18 21 13C21 8 17 4 12 4H11" stroke="currentColor" strokeWidth="2" strokeMiterlimit="10" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M11 4L13 2.75V5.25L11 4Z" stroke="currentColor" strokeWidth="2" />
            <path d="M8 13H16" stroke="currentColor" strokeWidth="2" strokeMiterlimit="10" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={redoStack.length === 0}
          className="icon-fixed-36 flex items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors -mt-1 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          title="다시실행 (Ctrl+Y)"
        >
          <svg width="20" height="23" viewBox="0 0 20 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-20">
            <path d="M9.53027 0.957031L11.5303 2.20703L12.8867 3.05469L11.5303 3.90234L9.53027 5.15234L8 6.10938V4.30176C4.5333 5.18045 2 8.29857 2 12.0547C2 16.5024 5.55228 20.0547 10 20.0547C14.4477 20.0547 18 16.5024 18 12.0547C18 11.5024 18.4477 11.0547 19 11.0547C19.5523 11.0547 20 11.5024 20 12.0547C20 17.607 15.5523 22.0547 10 22.0547C4.44772 22.0547 0 17.607 0 12.0547C0 7.18802 3.41712 3.17007 8 2.25195V0L9.53027 0.957031ZM7 8.59082C7 7.82102 7.83333 7.33971 8.5 7.72461L14.5 11.1885C15.1667 11.5734 15.1667 12.536 14.5 12.9209L8.5 16.3848C7.83333 16.7697 7 16.2884 7 15.5186V8.59082Z" fill="currentColor" />
          </svg>
        </button>
      </div>

      <CanvasToolOptionsPopup
        isOpen={toolOptionsOpen}
        onClose={() => { setToolOptionsOpen(false); setToolOptionsFor(null) }}
        tool={toolOptionsFor}
        position={toolOptionsPosition}
        pencilOptions={pencilOptions}
        onPencilOptionsChange={setPencilOptions}
        markerOptions={markerOptions}
        onMarkerOptionsChange={setMarkerOptions}
        eraserOptions={eraserOptions}
        onEraserOptionsChange={setEraserOptions}
        textOptions={textOptions}
        onTextOptionsChange={(o) => {
          setTextOptions(o)
          if (editingTextId) {
            const editingObj = objects.find((x) => x.type === 'text' && x.id === editingTextId) as TextObject | undefined
            if (editingObj) {
              saveToUndo()
              const w = measureTextWidth(editingObj.text, o.font, o.fontSize)
              const newWidth = Math.max(editingObj.width, w)
              setObjects((prev) =>
                prev.map((obj) =>
                  obj.type === 'text' && obj.id === editingTextId
                    ? { ...obj, font: o.font, fontSize: o.fontSize, color: o.textColor, width: newWidth }
                    : obj
                )
              )
            }
          }
        }}
      />

      {/* 캔버스 영역 */}
      <div
        ref={canvasRef}
        className="flex-1 overflow-hidden relative cursor-crosshair"
        style={{
          cursor: isPanning ? 'grabbing' : effectiveTool === 'hand' ? 'grab' : draggingTextId || draggingStrokeId ? 'grabbing' : resizingImageId ? 'nwse-resize' : effectiveTool ? 'crosshair' : 'default',
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={(e) => {
          const toolToShow = editingTextId
            ? 'text'
            : effectiveTool && ['pencil', 'marker', 'eraser', 'text'].includes(effectiveTool)
              ? effectiveTool
              : null
          if (toolToShow) {
            e.preventDefault()
            if (toolToShow === 'text' && !editingTextId) {
              const world = getWorldPoint(e as unknown as React.MouseEvent)
              const hit = findObjectAt(world.x, world.y)
              if (hit?.type === 'text') {
                setEditingTextId(hit.id)
                setEditingText((hit as TextObject).text)
              }
            }
            setToolOptionsPosition({ x: e.clientX, y: e.clientY })
            setToolOptionsFor(toolToShow as ToolForOptions)
            setToolOptionsOpen(true)
          }
        }}
      >
        <span
          ref={textMeasureRef}
          aria-hidden
          className="absolute opacity-0 pointer-events-none whitespace-pre text-sm"
          style={{ left: -9999, top: 0 }}
        />
        <svg
          ref={svgRef}
          className="absolute inset-0 w-full h-full bg-surface-bg"
        >
          <g
            ref={contentRef}
            transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
            style={{ transformOrigin: '0 0' }}
          >
            {[...objects]
              .sort((a, b) => {
                const order = (o: CanvasObject) => (o.type === 'marker' ? 0 : 1)
                return order(a) - order(b)
              })
              .map((obj) => {
              if (obj.type === 'pencil') {
                const color = obj.color ?? pencilOptions.brushColor
                const strokeWidth = obj.strokeWidth ?? pencilOptions.brushSize
                return (
                  <path
                    key={obj.id}
                    d={pathFromPoints(obj.points)}
                    fill="none"
                    stroke={color}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ paintOrder: 'stroke' }}
                  />
                )
              }
              if (obj.type === 'marker') {
                const d = pathFromPoints(obj.points)
                const color = obj.color ?? markerOptions.markerColor
                const size = obj.strokeWidth ?? markerOptions.markerSize
                const strokeW = size * 1.67
                return (
                  <path
                    key={obj.id}
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.4}
                    vectorEffect="non-scaling-stroke"
                  />
                )
              }
              if (obj.type === 'text') {
                const isSelected = editingTextId === obj.id
                return (
                  <g key={obj.id}>
                    {isSelected && (
                      <rect
                        x={obj.x - 2}
                        y={obj.y - 2}
                        width={obj.width + 4}
                        height={obj.height + 4}
                        fill="none"
                        stroke="#F97E32"
                        strokeWidth={1.5}
                        strokeDasharray="4 2"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    <foreignObject x={obj.x} y={obj.y} width={obj.width} height={obj.height}>
                      <div
                        xmlns="http://www.w3.org/1999/xhtml"
                        className="min-w-[60px] min-h-[22px] px-2 py-1 rounded bg-transparent flex items-center justify-center text-center"
                        style={{
                          fontFamily: obj.font ?? textOptions.font,
                          fontSize: (obj.fontSize ?? textOptions.fontSize) + 'px',
                          color: obj.color ?? textOptions.textColor,
                        }}
                      >
                        {isSelected ? (
                          <input
                            ref={textInputRef}
                            type="text"
                            value={editingText}
                            onChange={(e) => handleTextChange(obj.id, e.target.value)}
                            onKeyDown={(e) => handleTextKeyDown(e, obj.id)}
                            onBlur={handleTextBlur}
                            onClick={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            className="w-full h-full bg-transparent border-0 outline-none text-center"
                            style={{ minWidth: 60, fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit' }}
                            autoFocus
                          />
                        ) : (
                          <span className="block w-full min-h-[22px]">{obj.text || '\u00A0'}</span>
                        )}
                      </div>
                    </foreignObject>
                  </g>
                )
              }
              if (obj.type === 'image') {
                const isSelected = selectedImageId === obj.id
                return (
                  <g key={obj.id} data-image-id={obj.id}>
                    <image
                      href={obj.src}
                      x={obj.x}
                      y={obj.y}
                      width={obj.width}
                      height={obj.height}
                      preserveAspectRatio="none"
                    />
                    {isSelected && (
                      <>
                        <rect
                          x={obj.x - 2}
                          y={obj.y - 2}
                          width={obj.width + 4}
                          height={obj.height + 4}
                          fill="none"
                          stroke="#F97E32"
                          strokeWidth={1.5}
                          strokeDasharray="4 2"
                          vectorEffect="non-scaling-stroke"
                        />
                        {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                          <rect
                            key={h}
                            x={
                              h === 'nw' || h === 'sw'
                                ? obj.x - RESIZE_HANDLE_SIZE / 2
                                : obj.x + obj.width - RESIZE_HANDLE_SIZE / 2
                            }
                            y={
                              h === 'nw' || h === 'ne'
                                ? obj.y - RESIZE_HANDLE_SIZE / 2
                                : obj.y + obj.height - RESIZE_HANDLE_SIZE / 2
                            }
                            width={RESIZE_HANDLE_SIZE}
                            height={RESIZE_HANDLE_SIZE}
                            fill="#F97E32"
                            stroke="#fff"
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                            style={{ cursor: `${h}-resize` }}
                          />
                        ))}
                      </>
                    )}
                  </g>
                )
              }
              return null
            })}
            {isDrawing && currentStroke.length > 1 && (
              <>
                {effectiveTool === 'pencil' && (
                  <path
                    d={pathFromPoints(currentStroke)}
                    fill="none"
                    stroke={pencilOptions.brushColor}
                    strokeWidth={pencilOptions.brushSize}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {effectiveTool === 'marker' && (
                  <path
                    d={pathFromPoints(currentStroke)}
                    fill="none"
                    stroke={markerOptions.markerColor}
                    strokeWidth={markerOptions.markerSize * 1.67}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.4}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </>
            )}
          </g>
        </svg>
      </div>
    </div>
  )
}
