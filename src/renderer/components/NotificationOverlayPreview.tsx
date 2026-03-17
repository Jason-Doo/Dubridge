import { useEffect } from 'react'
import type { NotificationPosition, Settings } from '../lib/settings'

const POSITION_CLASSES: Record<NotificationPosition, string> = {
  'top-left': 'top-4 left-4',
  'top-center': 'top-4 left-1/2 -translate-x-1/2',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2',
  'bottom-right': 'bottom-4 right-4'
}

interface NotificationOverlayPreviewProps {
  settings: Pick<
    Settings,
    'notificationPosition' | 'notificationSize' | 'notificationDuration' | 'notificationTimerSeconds' | 'theme'
  >
  onClose: () => void
}

export default function NotificationOverlayPreview({ settings, onClose }: NotificationOverlayPreviewProps) {
  const isTimer = settings.notificationDuration === 'timer'
  const seconds = settings.notificationTimerSeconds

  useEffect(() => {
    if (!isTimer) return
    const t = setTimeout(onClose, seconds * 1000)
    return () => clearTimeout(t)
  }, [isTimer, seconds, onClose])

  return (
    <div
      className={`fixed z-[9999] ${POSITION_CLASSES[settings.notificationPosition]}`}
      style={{ transform: settings.notificationPosition.includes('center') ? undefined : undefined }}
    >
      <div
        className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-xl px-4 py-3 min-w-[240px] max-w-[320px] relative"
        style={{
          transform: `scale(${settings.notificationSize / 100})`,
          transformOrigin:
            settings.notificationPosition.includes('right')
              ? settings.notificationPosition.includes('bottom')
                ? 'bottom right'
                : 'top right'
              : settings.notificationPosition.includes('left')
                ? settings.notificationPosition.includes('bottom')
                  ? 'bottom left'
                  : 'top left'
                : settings.notificationPosition.includes('bottom')
                  ? 'bottom center'
                  : 'top center'
        }}
      >
        <p className="font-medium text-sm text-gray-800 dark:text-gray-200">업무 등록 알림</p>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
          새로운 &lt;회의 일정&gt; 업무가 등록되었습니다.
        </p>
        {!isTimer && (
          <button
            onClick={onClose}
            className="absolute top-2 right-2 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-500"
          >
            ×
          </button>
        )}
      </div>
    </div>
  )
}
