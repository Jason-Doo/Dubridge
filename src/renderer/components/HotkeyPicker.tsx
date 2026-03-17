import { useState, useEffect, useCallback } from 'react'

const MODIFIER_KEYS = ['Control', 'Alt', 'Shift', 'Meta'] as const
const KEY_LABELS: Record<string, string> = {
  Control: 'Ctrl',
  Meta: 'Win',
  Alt: 'Alt',
  Shift: 'Shift',
  PrintScreen: 'PrintScreen'
}

function formatHotkey(keys: string[]): string {
  const mods = keys.filter((k) => MODIFIER_KEYS.includes(k as (typeof MODIFIER_KEYS)[number]))
  const primary = keys.find((k) => !MODIFIER_KEYS.includes(k as (typeof MODIFIER_KEYS)[number]))
  const ordered = [...mods.sort((a, b) => MODIFIER_KEYS.indexOf(a as (typeof MODIFIER_KEYS)[number]) - MODIFIER_KEYS.indexOf(b as (typeof MODIFIER_KEYS)[number])), primary].filter(Boolean)
  return ordered.map((k) => KEY_LABELS[k] ?? k).join('+')
}

interface HotkeyPickerProps {
  value: string
  onChange: (value: string) => void
  minKeys?: number
  maxKeys?: number
  className?: string
}

export default function HotkeyPicker({
  value,
  onChange,
  minKeys = 2,
  maxKeys = 3,
  className = ''
}: HotkeyPickerProps) {
  const [listening, setListening] = useState(false)
  const [captured, setCaptured] = useState<string[]>([])

  const processKeys = useCallback(
    (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const mods: string[] = []
      if (e.ctrlKey) mods.push('Control')
      if (e.altKey) mods.push('Alt')
      if (e.shiftKey) mods.push('Shift')
      if (e.metaKey) mods.push('Meta')
      const isPrintScreen = e.code === 'PrintScreen' || e.key === 'PrintScreen'
      const primary = isPrintScreen ? 'PrintScreen' : e.key === ' ' ? 'Space' : e.key
      const isMod = MODIFIER_KEYS.includes(primary as (typeof MODIFIER_KEYS)[number])
      const keys = isMod ? mods : [...mods, primary]
      const unique = Array.from(new Set(keys))
      if (unique.length >= minKeys && unique.length <= maxKeys) {
        const hasNonMod = unique.some((k) => !MODIFIER_KEYS.includes(k as (typeof MODIFIER_KEYS)[number]))
        if (hasNonMod) {
          onChange(formatHotkey(unique))
          setListening(false)
        }
      } else {
        setCaptured(unique)
      }
    },
    [onChange, minKeys, maxKeys]
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => processKeys(e),
    [processKeys]
  )

  const handleKeyUp = useCallback(
    (e: KeyboardEvent) => {
      if (e.code === 'PrintScreen' || e.key === 'PrintScreen') {
        processKeys(e)
      }
    },
    [processKeys]
  )

  const handleBlur = useCallback(() => {
    setListening(false)
    setCaptured([])
  }, [])

  useEffect(() => {
    if (!listening) return
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
      window.removeEventListener('blur', handleBlur)
    }
  }, [listening, handleKeyDown, handleKeyUp, handleBlur])

  const displayValue = listening
    ? captured.length > 0
      ? formatHotkey(captured) + '...'
      : '키를 누르세요 (2~3키)'
    : value

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span
        className={`min-w-[140px] px-3 py-1.5 rounded border text-sm ${
          listening
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800'
        }`}
      >
        {displayValue}
      </span>
      <button
        type="button"
        onClick={() => setListening((v) => !v)}
        className="px-3 py-1.5 text-sm rounded border border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
      >
        {listening ? '취소' : '변경'}
      </button>
    </div>
  )
}
