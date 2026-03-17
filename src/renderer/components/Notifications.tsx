import { useState } from 'react'

const INITIAL_NOTIFICATIONS = [
  {
    id: 1,
    type: '업무 등록 알림',
    message: '새로운 <케이스 일정문의> 업무가 등록되었습니다.',
  },
  {
    id: 2,
    type: '일정 등록 알림',
    message: '새로운 <회의> 일정이 등록되었습니다.',
  },
]

export default function Notifications() {
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS)

  const remove = (id: number) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }

  if (notifications.length === 0) return null

  return (
    <div className="absolute bottom-16 left-4 z-50 space-y-2 max-w-sm">
      {notifications.map((n) => (
        <div
          key={n.id}
          className="bg-primary/90 text-white rounded-lg shadow-lg px-4 py-3 relative pr-8"
        >
          <p className="font-medium text-sm">{n.type}</p>
          <p className="text-sm opacity-95 mt-1">{n.message}</p>
          <button
            onClick={() => remove(n.id)}
            className="absolute top-2 right-2 p-1 hover:bg-white/20 rounded"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">×</svg>
          </button>
        </div>
      ))}
    </div>
  )
}
