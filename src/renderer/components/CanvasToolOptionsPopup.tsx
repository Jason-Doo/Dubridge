import { useState, useEffect } from 'react'

export type ToolForOptions = 'pencil' | 'marker' | 'eraser' | 'text'

export interface PencilOptions {
  brushSize: number
  brushColor: string
  presetColors: string[]
}

export interface MarkerOptions {
  markerSize: number
  markerColor: string
  presetColors: string[]
}

export interface EraserOptions {
  eraserSize: number
}

export interface TextOptions {
  font: string
  fontSize: number
  textColor: string
  presetColors: string[]
}

const DEFAULT_PENCIL: PencilOptions = {
  brushSize: 2,
  brushColor: '#374151',
  presetColors: ['#374151', '#F97E32', '#EF4444', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#6B7280', '#000000'],
}

const DEFAULT_MARKER: MarkerOptions = {
  markerSize: 12,
  markerColor: '#F97E32',
  presetColors: ['#F97E32', '#374151', '#EF4444', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#6B7280', '#000000'],
}

const DEFAULT_ERASER: EraserOptions = {
  eraserSize: 15,
}

const DEFAULT_TEXT: TextOptions = {
  font: 'Noto Sans KR',
  fontSize: 14,
  textColor: '#374151',
  presetColors: ['#374151', '#F97E32', '#EF4444', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#6B7280', '#000000'],
}

const WEB_FONTS = [
  'Noto Sans KR',
  'Noto Serif KR',
  'Do Hyeon',
  'Jua',
  'Nanum Gothic',
  'Arial',
  'Helvetica',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Verdana',
  'system-ui',
]

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-10 h-8 flex items-center justify-center text-gray-500 hover:text-primary rounded-sm transition-colors cursor-pointer absolute right-0 top-0"
    >
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="8.75" y1="0.749991" x2="0.81066" y2="8.68933" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="0.75" y1="-0.75" x2="11.9779" y2="-0.75" transform="matrix(0.707107 0.707107 0.707107 -0.707107 0.75 -0.310669)" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </button>
  )
}

function LabelRow({ label }: { label: string }) {
  return (
    <div className="text-left text-sm font-medium text-gray-700 mb-1.5">
      {label}
    </div>
  )
}

function ColorOptionRow({
  color,
  onColorChange,
  presetColors,
  onPresetSelect,
  onPresetSave,
}: {
  color: string
  onColorChange: (c: string) => void
  presetColors: string[]
  onPresetSelect: (index: number) => void
  onPresetSave: (index: number, color: string) => void
}) {
  return (
    <div className="flex gap-3 items-center">
      <input
        type="color"
        value={color}
        onChange={(e) => onColorChange(e.target.value)}
        className="w-10 h-10 rounded cursor-pointer border border-gray-300 p-0.5 bg-white"
      />
      <div className="flex flex-wrap gap-2">
        {presetColors.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPresetSelect(i)}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onPresetSave(i, color)
            }}
            className="w-7 h-7 rounded-full border-2 border-gray-300 hover:border-primary transition-colors shrink-0"
            style={{ backgroundColor: c }}
            title="왼쪽클릭: 선택, 우클릭: 저장"
          />
        ))}
      </div>
    </div>
  )
}

function SizeOptionRow({
  value,
  min,
  max,
  onChange,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}) {
  const [inputVal, setInputVal] = useState(String(value))
  useEffect(() => {
    setInputVal(String(value))
  }, [value])

  const handleInputChange = (v: string) => {
    setInputVal(v)
    const n = parseInt(v, 10)
    if (!isNaN(n) && n >= min && n <= max) onChange(n)
  }

  return (
    <div className="flex gap-3 items-center">
      <input
        type="text"
        value={inputVal}
        onChange={(e) => handleInputChange(e.target.value)}
        onBlur={() => setInputVal(String(value))}
        className="w-14 h-8 text-center text-sm border border-gray-300 rounded px-2 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
      />
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary"
      />
    </div>
  )
}

export interface CanvasToolOptionsPopupProps {
  isOpen: boolean
  onClose: () => void
  tool: ToolForOptions | null
  position: { x: number; y: number }
  pencilOptions: PencilOptions
  onPencilOptionsChange: (o: PencilOptions) => void
  markerOptions: MarkerOptions
  onMarkerOptionsChange: (o: MarkerOptions) => void
  eraserOptions: EraserOptions
  onEraserOptionsChange: (o: EraserOptions) => void
  textOptions: TextOptions
  onTextOptionsChange: (o: TextOptions) => void
}

const POPUP_WIDTH = 320

export default function CanvasToolOptionsPopup({
  isOpen,
  onClose,
  tool,
  position,
  pencilOptions,
  onPencilOptionsChange,
  markerOptions,
  onMarkerOptionsChange,
  eraserOptions,
  onEraserOptionsChange,
  textOptions,
  onTextOptionsChange,
}: CanvasToolOptionsPopupProps) {
  const [adjustedPos, setAdjustedPos] = useState(position)
  useEffect(() => {
    if (!isOpen) return
    let x = position.x
    let y = position.y
    const pad = 8
    if (x + POPUP_WIDTH > window.innerWidth - pad) x = window.innerWidth - POPUP_WIDTH - pad
    if (x < pad) x = pad
    if (y < pad) y = pad
    setAdjustedPos({ x, y })
  }, [isOpen, position.x, position.y])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (isOpen && !target.closest('[data-tool-options-popup]')) {
        onClose()
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handler)
      return () => document.removeEventListener('mousedown', handler)
    }
  }, [isOpen, onClose])

  if (!isOpen || !tool) return null

  return (
    <div
      data-tool-options-popup
      className="fixed z-[100] w-[320px] bg-white rounded-[10px] shadow-xl border border-gray-200 p-4 max-h-[calc(100vh-16px)] overflow-y-auto"
      style={{ left: adjustedPos.x, top: adjustedPos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="relative pr-10 mb-4">
        <h3 className="text-sm font-semibold text-gray-800">
          {tool === 'pencil' && '연필 설정'}
          {tool === 'marker' && '마커 설정'}
          {tool === 'eraser' && '지우개 설정'}
          {tool === 'text' && '텍스트 설정'}
        </h3>
        <CloseButton onClick={onClose} />
      </div>

      {tool === 'pencil' && (
        <div className="space-y-4">
          <div>
            <LabelRow label="브러시 크기" />
            <SizeOptionRow
              value={pencilOptions.brushSize}
              min={1}
              max={30}
              onChange={(v) => onPencilOptionsChange({ ...pencilOptions, brushSize: v })}
            />
          </div>
          <div>
            <LabelRow label="브러시 색상" />
            <ColorOptionRow
              color={pencilOptions.brushColor}
              onColorChange={(c) => onPencilOptionsChange({ ...pencilOptions, brushColor: c })}
              presetColors={pencilOptions.presetColors}
              onPresetSelect={(i) => onPencilOptionsChange({ ...pencilOptions, brushColor: pencilOptions.presetColors[i] })}
              onPresetSave={(i, c) => {
                const next = [...pencilOptions.presetColors]
                next[i] = c
                onPencilOptionsChange({ ...pencilOptions, presetColors: next })
              }}
            />
          </div>
        </div>
      )}

      {tool === 'marker' && (
        <div className="space-y-4">
          <div>
            <LabelRow label="마커 크기" />
            <SizeOptionRow
              value={markerOptions.markerSize}
              min={5}
              max={30}
              onChange={(v) => onMarkerOptionsChange({ ...markerOptions, markerSize: v })}
            />
          </div>
          <div>
            <LabelRow label="마커 색상" />
            <ColorOptionRow
              color={markerOptions.markerColor}
              onColorChange={(c) => onMarkerOptionsChange({ ...markerOptions, markerColor: c })}
              presetColors={markerOptions.presetColors}
              onPresetSelect={(i) => onMarkerOptionsChange({ ...markerOptions, markerColor: markerOptions.presetColors[i] })}
              onPresetSave={(i, c) => {
                const next = [...markerOptions.presetColors]
                next[i] = c
                onMarkerOptionsChange({ ...markerOptions, presetColors: next })
              }}
            />
          </div>
        </div>
      )}

      {tool === 'eraser' && (
        <div>
          <LabelRow label="지우개 크기" />
          <SizeOptionRow
            value={eraserOptions.eraserSize}
            min={5}
            max={30}
            onChange={(v) => onEraserOptionsChange({ ...eraserOptions, eraserSize: v })}
          />
        </div>
      )}

      {tool === 'text' && (
        <div className="space-y-4">
          <div>
            <LabelRow label="폰트" />
            <select
              value={textOptions.font}
              onChange={(e) => onTextOptionsChange({ ...textOptions, font: e.target.value })}
              className="w-full h-9 text-sm border border-gray-300 rounded px-3 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary bg-white"
            >
              {WEB_FONTS.map((f) => (
                <option key={f} value={f} style={{ fontFamily: f }}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div>
            <LabelRow label="텍스트 크기" />
            <SizeOptionRow
              value={textOptions.fontSize}
              min={5}
              max={30}
              onChange={(v) => onTextOptionsChange({ ...textOptions, fontSize: v })}
            />
          </div>
          <div>
            <LabelRow label="텍스트 색상" />
            <ColorOptionRow
              color={textOptions.textColor}
              onColorChange={(c) => onTextOptionsChange({ ...textOptions, textColor: c })}
              presetColors={textOptions.presetColors}
              onPresetSelect={(i) => onTextOptionsChange({ ...textOptions, textColor: textOptions.presetColors[i] })}
              onPresetSave={(i, c) => {
                const next = [...textOptions.presetColors]
                next[i] = c
                onTextOptionsChange({ ...textOptions, presetColors: next })
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export { DEFAULT_PENCIL, DEFAULT_MARKER, DEFAULT_ERASER, DEFAULT_TEXT }
