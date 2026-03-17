import { useEffect } from 'react'
import type { NotificationPosition, Settings } from '../lib/settings'

const POSITION_CLASSES: Record<NotificationPosition, string> = {
  'top-left': 'top-4 left-4',
  'top-center': 'top-4 left-1/2 -translate-x-1/2',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2',
  'bottom-right': 'bottom-4 right-4',
}

interface GenericNotificationOverlayProps {
  title: string
  body: string
  settings: Pick<
    Settings,
    'notificationPosition' | 'notificationSize' | 'notificationDuration' | 'notificationTimerSeconds'
  >
  onClose: () => void
  onClick?: () => void
}

export default function GenericNotificationOverlay({
  title,
  body,
  settings,
  onClose,
  onClick,
}: GenericNotificationOverlayProps) {
  const isTimer = settings.notificationDuration === 'timer'
  const seconds = settings.notificationTimerSeconds

  useEffect(() => {
    if (!isTimer) return
    const t = setTimeout(onClose, seconds * 1000)
    return () => clearTimeout(t)
  }, [isTimer, seconds, onClose])

  const handleClick = () => {
    onClick?.()
    onClose()
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick ? handleClick : undefined}
      onKeyDown={(e) => onClick && e.key === 'Enter' && handleClick()}
      className={`fixed z-[9999] ${onClick ? 'cursor-pointer' : ''} ${POSITION_CLASSES[settings.notificationPosition]}`}
    >
      <div
        className={`bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-xl px-4 py-3 min-w-[240px] max-w-[320px] relative ${onClick ? 'hover:bg-gray-50 dark:hover:bg-gray-700/80 transition-colors' : ''}`}
        style={{
          transform: `scale(${settings.notificationSize / 100})`,
          transformOrigin: settings.notificationPosition.includes('right')
            ? settings.notificationPosition.includes('bottom')
              ? 'bottom right'
              : 'top right'
            : settings.notificationPosition.includes('left')
              ? settings.notificationPosition.includes('bottom')
                ? 'bottom left'
                : 'top left'
              : settings.notificationPosition.includes('bottom')
                ? 'bottom center'
                : 'top center',
        }}
      >
        <p className="font-medium text-sm text-gray-800 dark:text-gray-200">{title}</p>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">{body}</p>
        {!isTimer && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              onClose()
            }}
            className="absolute top-2 right-2 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-500"
          >
            ×
          </button>
        )}
      </div>
    </div>
  )
}
