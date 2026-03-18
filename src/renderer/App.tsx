import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react'
import Header from './components/Header'
import TaskListPanel from './components/TaskListPanel'
import ChecklistPanel from './components/ChecklistPanel'
import ScheduleListPanel from './components/ScheduleListPanel'
import CanvasPanel from './components/CanvasPanel'
import ProjectPanel from './components/ProjectPanel'
import SettingsPanel from './components/SettingsPanel'
import MailListPanel from './components/MailListPanel'
import ChatPanel from './components/ChatPanel'
import ChatPopup from './components/ChatPopup'
import ChatNotificationOverlay from './components/ChatNotificationOverlay'
import TaskNotificationOverlay from './components/TaskNotificationOverlay'
import GenericNotificationOverlay from './components/GenericNotificationOverlay'
import BottomBar, { type AttachmentItem } from './components/BottomBar'
const VoiceCaptureBridge = lazy(() =>
  import('./components/VoiceCaptureBridge').then((m) => ({ default: m.VoiceCaptureBridge }))
)
import FloatingChatButton from './components/FloatingChatButton'
import { useChatMessages } from './hooks/useChatMessages'
import { uploadProgramTaskFile } from './lib/messagesAssets'
import { useChatRealtimeBroadcast } from './hooks/useChatRealtimeBroadcast'
import { useTaskNotifications } from './hooks/useTaskNotifications'
import { useProjectNotifications } from './hooks/useProjectNotifications'
import { useScheduleNotifications } from './hooks/useScheduleNotifications'
import { useMailNotifications } from './hooks/useMailNotifications'
import { useUnreadTabs } from './hooks/useUnreadTabs'
import { useSettingsContext } from './contexts/SettingsContext'
import { useNotificationSound } from './hooks/useNotificationSound'

const CHAT_READ_KEY = 'dubridge_chat_read'

function loadLastReadCount(): number {
  try {
    const raw = localStorage.getItem(CHAT_READ_KEY)
    if (raw) {
      const n = parseInt(raw, 10)
      if (!isNaN(n)) return n
    }
  } catch {
    // ignore
  }
  return 0
}

function saveLastReadCount(count: number) {
  try {
    localStorage.setItem(CHAT_READ_KEY, String(count))
  } catch {
    // ignore
  }
}
const PAGE_ORDER = ['프로젝트', '일정목록', '메일', '캔버스', '체크리스트'] as const

function PageContent({
  page,
  viewMode,
  taskKeyword,
  setTaskKeyword,
  taskStartDate,
  setTaskStartDate,
  taskEndDate,
  setTaskEndDate,
  taskStatusFilter,
  setTaskStatusFilter,
  onSendChatMessage,
  selectedProjectId,
  onSelectedProjectChange,
  calendarMode,
  onCalendarModeChange,
}: {
  page: string
  viewMode: 'split' | 'full'
  taskKeyword: string
  setTaskKeyword: (v: string) => void
  taskStartDate: Date | null
  setTaskStartDate: (d: Date | null) => void
  taskEndDate: Date | null
  setTaskEndDate: (d: Date | null) => void
  taskStatusFilter: string
  setTaskStatusFilter: (v: string) => void
  onSendChatMessage?: (content: string) => void
  selectedProjectId: string | null
  onSelectedProjectChange: (id: string | null) => void
  calendarMode: boolean
  onCalendarModeChange: (v: boolean) => void
}) {
  switch (page) {
    case '프로젝트':
      return (
        <ProjectPanel
          viewMode={viewMode}
          taskKeyword={taskKeyword}
          onTaskKeywordChange={setTaskKeyword}
          taskStartDate={taskStartDate}
          onTaskStartDateChange={setTaskStartDate}
          taskEndDate={taskEndDate}
          onTaskEndDateChange={setTaskEndDate}
          taskStatusFilter={taskStatusFilter}
          onTaskStatusFilterChange={setTaskStatusFilter}
          onSendChatMessage={onSendChatMessage}
          selectedProjectId={selectedProjectId}
          onSelectedProjectChange={onSelectedProjectChange}
        />
      )
    case '업무목록':
      return (
        <TaskListPanel
          viewMode={viewMode}
          keyword={taskKeyword}
          onKeywordChange={setTaskKeyword}
          startDate={taskStartDate}
          onStartDateChange={setTaskStartDate}
          endDate={taskEndDate}
          onEndDateChange={setTaskEndDate}
          statusFilter={taskStatusFilter}
          onStatusFilterChange={setTaskStatusFilter}
          onSendChatMessage={onSendChatMessage}
        />
      )
    case '일정목록':
      return (
        <ScheduleListPanel
          viewMode={viewMode}
          keyword={taskKeyword}
          onKeywordChange={setTaskKeyword}
          onSendChatMessage={onSendChatMessage}
          calendarMode={calendarMode}
          onCalendarModeChange={onCalendarModeChange}
        />
      )
    case '메일':
      return <MailListPanel viewMode={viewMode} />
    case '캔버스':
      return <CanvasPanel viewMode={viewMode} />
    case '체크리스트':
      return (
        <ChecklistPanel
          viewMode={viewMode}
          keyword={taskKeyword}
          onKeywordChange={setTaskKeyword}
          startDate={taskStartDate}
          onStartDateChange={setTaskStartDate}
          endDate={taskEndDate}
          onEndDateChange={setTaskEndDate}
        />
      )
    case '설정':
      return <SettingsPanel viewMode={viewMode} />
    default:
      return (
        <TaskListPanel
          viewMode={viewMode}
          keyword={taskKeyword}
          onKeywordChange={setTaskKeyword}
          startDate={taskStartDate}
          onStartDateChange={setTaskStartDate}
          endDate={taskEndDate}
          onEndDateChange={setTaskEndDate}
          statusFilter={taskStatusFilter}
          onStatusFilterChange={setTaskStatusFilter}
          onSendChatMessage={onSendChatMessage}
        />
      )
  }
}

export default function App() {
  const [currentPage, setCurrentPage] = useState('프로젝트')
  const currentPageRef = useRef(currentPage)
  const [viewMode, setViewMode] = useState<'split' | 'full'>('split')
  const [taskKeyword, setTaskKeyword] = useState('')
  const [taskStartDate, setTaskStartDate] = useState<Date | null>(null)
  const [taskEndDate, setTaskEndDate] = useState<Date | null>(null)
  const [taskStatusFilter, setTaskStatusFilter] = useState('all')
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [calendarMode, setCalendarMode] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatNotificationOverlayOpen, setChatNotificationOverlayOpen] = useState(false)
  const [taskNotificationOverlayOpen, setTaskNotificationOverlayOpen] = useState(false)
  const [projectNotificationOverlayOpen, setProjectNotificationOverlayOpen] = useState(false)
  const [scheduleNotificationOverlayOpen, setScheduleNotificationOverlayOpen] = useState(false)
  const [mailNotificationOverlayOpen, setMailNotificationOverlayOpen] = useState(false)
  const [quickCommand, setQuickCommand] = useState('')
  const [attachments, setAttachments] = useState<AttachmentItem[]>([])
  const [lastReadCount, setLastReadCount] = useState(loadLastReadCount)
  const [isAppFocused, setIsAppFocused] = useState(() => document.hasFocus() && !document.hidden)
  const [isVoiceRecording, setIsVoiceRecording] = useState(false)
  const prevPageBeforeSettingsRef = useRef('프로젝트')
  const { settings, update } = useSettingsContext()

  useEffect(() => {
    if (currentPage !== '설정') prevPageBeforeSettingsRef.current = currentPage
  }, [currentPage])
  useEffect(() => {
    currentPageRef.current = currentPage
  }, [currentPage])
  const playNotificationSound = useNotificationSound()

  const handleNewTask = useCallback(() => {
    if (!settings.notificationEnabled) return

    if (!isAppFocused) {
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          const n = new Notification('업무 알림', { body: '새로운 업무가 도착했습니다.' })
          n.onclick = () => {
            window.electronAPI?.focusWindow?.()
            window.dispatchEvent(new CustomEvent('app:go-to-tasks'))
          }
          playNotificationSound()
        } else if (Notification.permission !== 'denied' && settings.toastNotification) {
          Notification.requestPermission().then((p) => {
            if (p === 'granted') {
              const n = new Notification('업무 알림', { body: '새로운 업무가 도착했습니다.' })
              n.onclick = () => {
                window.electronAPI?.focusWindow?.()
                window.dispatchEvent(new CustomEvent('app:go-to-tasks'))
              }
              playNotificationSound()
            }
          })
        }
      }
      return
    }

    setTaskNotificationOverlayOpen(true)
    playNotificationSound()
  }, [settings.notificationEnabled, settings.toastNotification, isAppFocused, playNotificationSound])

  const handleNewProject = useCallback(() => {
    if (!settings.notificationEnabled) return

    if (!isAppFocused) {
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          const n = new Notification('프로젝트 알림', { body: '새로운 프로젝트가 등록되었습니다.' })
          n.onclick = () => {
            window.electronAPI?.focusWindow?.()
            window.dispatchEvent(new CustomEvent('app:go-to-projects'))
          }
          playNotificationSound()
        } else if (Notification.permission !== 'denied' && settings.toastNotification) {
          Notification.requestPermission().then((p) => {
            if (p === 'granted') {
              const n = new Notification('프로젝트 알림', { body: '새로운 프로젝트가 등록되었습니다.' })
              n.onclick = () => {
                window.electronAPI?.focusWindow?.()
                window.dispatchEvent(new CustomEvent('app:go-to-projects'))
              }
              playNotificationSound()
            }
          })
        }
      }
      return
    }

    setProjectNotificationOverlayOpen(true)
    playNotificationSound()
  }, [settings.notificationEnabled, settings.toastNotification, isAppFocused, playNotificationSound])

  const handleNewSchedule = useCallback(() => {
    if (!settings.notificationEnabled) return

    if (!isAppFocused) {
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          const n = new Notification('일정 알림', { body: '새로운 일정이 등록되었습니다.' })
          n.onclick = () => {
            window.electronAPI?.focusWindow?.()
            window.dispatchEvent(new CustomEvent('app:go-to-schedules'))
          }
          playNotificationSound()
        } else if (Notification.permission !== 'denied' && settings.toastNotification) {
          Notification.requestPermission().then((p) => {
            if (p === 'granted') {
              const n = new Notification('일정 알림', { body: '새로운 일정이 등록되었습니다.' })
              n.onclick = () => {
                window.electronAPI?.focusWindow?.()
                window.dispatchEvent(new CustomEvent('app:go-to-schedules'))
              }
              playNotificationSound()
            }
          })
        }
      }
      return
    }

    setScheduleNotificationOverlayOpen(true)
    playNotificationSound()
  }, [settings.notificationEnabled, settings.toastNotification, isAppFocused, playNotificationSound])

  const handleNewMail = useCallback(() => {
    if (!settings.notificationEnabled) return

    if (!isAppFocused) {
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          const n = new Notification('메일 알림', { body: '새로운 메일이 도착했습니다.' })
          n.onclick = () => {
            window.electronAPI?.focusWindow?.()
            window.dispatchEvent(new CustomEvent('app:go-to-mail'))
          }
          playNotificationSound()
        } else if (Notification.permission !== 'denied' && settings.toastNotification) {
          Notification.requestPermission().then((p) => {
            if (p === 'granted') {
              const n = new Notification('메일 알림', { body: '새로운 메일이 도착했습니다.' })
              n.onclick = () => {
                window.electronAPI?.focusWindow?.()
                window.dispatchEvent(new CustomEvent('app:go-to-mail'))
              }
              playNotificationSound()
            }
          })
        }
      }
      return
    }

    setMailNotificationOverlayOpen(true)
    playNotificationSound()
  }, [settings.notificationEnabled, settings.toastNotification, isAppFocused, playNotificationSound])

  const handleNewChatMessage = useCallback(() => {
    if (!settings.notificationEnabled) return
    const showToast = settings.toastNotification
    const showOverlay = settings.overlayNotification

    if (!isAppFocused) {
      if (showToast && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          const n = new Notification('채팅 알림', { body: '새로운 메시지가 도착했습니다.' })
          n.onclick = () => window.electronAPI?.focusWindow?.()
          playNotificationSound()
        } else if (Notification.permission !== 'denied') {
          Notification.requestPermission().then((p) => {
            if (p === 'granted') {
              const n = new Notification('채팅 알림', { body: '새로운 메시지가 도착했습니다.' })
              n.onclick = () => window.electronAPI?.focusWindow?.()
              playNotificationSound()
            }
          })
        }
      }
      return
    }

    if (viewMode === 'split') return
    if (viewMode === 'full' && chatOpen) return

    if (viewMode === 'full' && !chatOpen && showOverlay) {
      setChatNotificationOverlayOpen(true)
      playNotificationSound()
    }
  }, [
    settings.notificationEnabled,
    settings.toastNotification,
    settings.overlayNotification,
    isAppFocused,
    viewMode,
    chatOpen,
    playNotificationSound
  ])

  const { unreadProject, unreadTask, unreadSchedule, setUnreadProject, setUnreadTask, setUnreadSchedule, clearOnPageChange } = useUnreadTabs()

  const { newTaskCount, clearNewTaskCount } = useTaskNotifications({
    currentPage,
    onNewTask: handleNewTask,
    setUnreadTask
  })
  useProjectNotifications({ currentPage, onNewProject: handleNewProject, setUnreadProject })
  useScheduleNotifications({ currentPage, onNewSchedule: handleNewSchedule, setUnreadSchedule })
  useMailNotifications({ currentPage, onNewMail: handleNewMail })

  const { messages: chatMessages, loading: chatLoading, loadingMore: chatLoadingMore, hasMore: chatHasMore, error: chatError, isAiTyping, sendMessage, sendMessageWithAttachments, loadMoreOlder, handleCounterpartBroadcast } = useChatMessages({
    onNewMessage: handleNewChatMessage
  })
  useChatRealtimeBroadcast(viewMode === 'split' || chatOpen, handleCounterpartBroadcast)
  const hasUnread = chatMessages.length > lastReadCount

  useEffect(() => {
    if (currentPage === '프로젝트') clearNewTaskCount()
  }, [currentPage, clearNewTaskCount])

  const clearOnPageChangeRef = useRef(clearOnPageChange)
  clearOnPageChangeRef.current = clearOnPageChange

  useEffect(() => {
    const goToTasks = () => {
      setCurrentPage('프로젝트')
      clearNewTaskCount()
      clearOnPageChangeRef.current('프로젝트')
      setTaskNotificationOverlayOpen(false)
    }
    const goToProjects = () => {
      setCurrentPage('프로젝트')
      clearOnPageChangeRef.current('프로젝트')
      setProjectNotificationOverlayOpen(false)
    }
    const goToSchedules = () => {
      setCurrentPage('일정목록')
      clearOnPageChangeRef.current('일정목록')
      setScheduleNotificationOverlayOpen(false)
    }
    const goToMail = () => {
      setCurrentPage('메일')
      clearOnPageChangeRef.current('메일')
      setMailNotificationOverlayOpen(false)
    }
    window.addEventListener('app:go-to-tasks', goToTasks)
    window.addEventListener('app:go-to-projects', goToProjects)
    window.addEventListener('app:go-to-schedules', goToSchedules)
    window.addEventListener('app:go-to-mail', goToMail)
    return () => {
      window.removeEventListener('app:go-to-tasks', goToTasks)
      window.removeEventListener('app:go-to-projects', goToProjects)
      window.removeEventListener('app:go-to-schedules', goToSchedules)
      window.removeEventListener('app:go-to-mail', goToMail)
    }
  }, [clearNewTaskCount])

  useEffect(() => {
    const updateFocused = () => setIsAppFocused(document.hasFocus() && !document.hidden)
    window.addEventListener('focus', updateFocused)
    window.addEventListener('blur', updateFocused)
    document.addEventListener('visibilitychange', updateFocused)
    return () => {
      window.removeEventListener('focus', updateFocused)
      window.removeEventListener('blur', updateFocused)
      document.removeEventListener('visibilitychange', updateFocused)
    }
  }, [])

  useEffect(() => {
    saveLastReadCount(lastReadCount)
  }, [lastReadCount])

  useEffect(() => {
    if (viewMode === 'split') setChatOpen(false)
  }, [viewMode])

  const markChatAsRead = useCallback(() => {
    setLastReadCount(chatMessages.length)
  }, [chatMessages.length])

  const handleSendChatMessage = useCallback(
    async (content: string) => {
      if (!content.trim()) return
      await sendMessage(content)
      // 채팅 팝업 자동 열기 없음 (사용자가 채팅 버튼으로만 열도록)
    },
    [sendMessage]
  )
  const leftWidth = settings.leftPanelRatio ?? 0.47
  const [isDragging, setIsDragging] = useState(false)
  const isDraggingRef = useRef(false)
  const bottomInputRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    isDraggingRef.current = isDragging
    if (isDragging) {
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    } else {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    return () => {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isDragging])

  const handleMouseDown = useCallback(() => setIsDragging(true), [])
  const handleMouseUp = useCallback(() => setIsDragging(false), [])
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDraggingRef.current) return
    const newWidth = e.clientX / window.innerWidth
    if (newWidth >= 0.25 && newWidth <= 0.75) {
      update('leftPanelRatio', newWidth)
    }
  }, [update])

  useEffect(() => {
    window.addEventListener('mouseup', handleMouseUp)
    window.addEventListener('mousemove', handleMouseMove)
    return () => {
      window.removeEventListener('mouseup', handleMouseUp)
      window.removeEventListener('mousemove', handleMouseMove)
    }
  }, [handleMouseUp, handleMouseMove])

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onViewModeHotkey?.((mode) => {
      setViewMode(mode)
    })
    return () => unsubscribe?.()
  }, [])

  useEffect(() => {
    window.electronAPI?.registerCaptureHotkeys?.({
      capturePartialHotkey: settings.capturePartialHotkey,
      captureWindowHotkey: settings.captureWindowHotkey,
    })
  }, [settings.capturePartialHotkey, settings.captureWindowHotkey])

  const addAttachments = useCallback((files: File[]) => {
    setAttachments((prev) => [
      ...prev,
      ...files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        name: file.name,
        isImage: file.type.startsWith('image/'),
      })),
    ])
  }, [])

  const handleCaptureImageReceived = useCallback(
    async (data: { base64: string; mimeType: string }) => {
      try {
        const buf = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0))
        const blob = new Blob([buf], { type: data.mimeType || 'image/png' })
        const result = await uploadProgramTaskFile({ blob, filename: 'capture.png' })
        if (!result) throw new Error('업로드 실패')
        if (settings.notificationEnabled && settings.toastNotification && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            const n = new Notification('캡처 완료', { body: '이미지가 업로드되었습니다.' })
            n.onclick = () => window.electronAPI?.focusWindow?.()
            playNotificationSound()
          }
        }
      } catch (err) {
        if (settings.notificationEnabled && settings.toastNotification && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('캡처 실패', { body: '캡처 이미지 업로드에 실패했습니다.' })
          playNotificationSound()
        }
      }
    },
    [settings.notificationEnabled, settings.toastNotification, playNotificationSound]
  )

  useEffect(() => {
    const unsub = window.electronAPI?.onVoiceRecordingState?.(setIsVoiceRecording)
    return () => unsub?.()
  }, [])

  /* 음성은 programs_tasks_files 업로드만 함. voice:send-message는 사용하지 않음 (구 로직 제거) */

  const handleVoiceRecordingsToUpload = useCallback(
    async (data: { files: { base64: string; filename: string }[] }) => {
      if (!data.files?.length) return
      const count = data.files.length
      console.log('[음성파일 전송]', count, '개 파일 업로드 중')
      try {
        const files = data.files.map(({ base64, filename }) => {
          const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
          const blob = new Blob([bin], { type: 'audio/wav' })
          return { blob, filename }
        })
        await uploadProgramTaskFile(files)
        console.log('[음성파일 전송] 완료')
      } catch (err) {
        console.error('[voice] recordings upload failed:', err)
      }
    },
    []
  )

  useEffect(() => {
    const unsub = window.electronAPI?.onVoiceRecordingsToUpload?.(handleVoiceRecordingsToUpload)
    return () => unsub?.()
  }, [handleVoiceRecordingsToUpload])

  useEffect(() => {
    const unsub = window.electronAPI?.onCaptureImageReceived?.(handleCaptureImageReceived)
    const unsubErr = window.electronAPI?.onCaptureError?.(() => {})
    return () => {
      unsub?.()
      unsubErr?.()
    }
  }, [handleCaptureImageReceived])

  const addPastedImage = useCallback(async (blob: Blob) => {
    try {
      const buffer = await blob.arrayBuffer()
      const file = new File([buffer], 'image.png', { type: blob.type || 'image/png' })
      addAttachments([file])
    } catch (err) {
    }
  }, [addAttachments])

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      // 캔버스 페이지가 열린 상태에서 메시지 입력창이 포커싱되어있지 않으면,
      // 붙여넣기 이미지를 채팅에 첨부하지 않고 캔버스의 paste 핸들러가 동작하도록 막지 않는다.
      if (currentPageRef.current === '캔버스') {
        const active = document.activeElement
        const chatFocused = !!(bottomInputRef.current && active === bottomInputRef.current)
        if (!chatFocused) return
      }
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile()
          if (blob) {
            e.preventDefault()
            addPastedImage(blob)
            setTimeout(() => bottomInputRef.current?.focus(), 0)
          }
          return
        }
      }
    }
    document.addEventListener('paste', handlePaste, true)
    return () => document.removeEventListener('paste', handlePaste, true)
  }, [addPastedImage])

  useEffect(() => {
    const shouldSkipShortcut = () => {
      const active = document.activeElement
      if (!active) return false
      const tag = active.tagName
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'BUTTON' ||
        (active as HTMLElement).isContentEditable
      )
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (currentPage === '설정') {
          e.preventDefault()
          setCurrentPage(prevPageBeforeSettingsRef.current)
        }
        return
      }
      if (e.key === 'F1') {
        e.preventDefault()
        setViewMode('split')
        return
      }
      if (e.key === 'F2') {
        e.preventDefault()
        setViewMode('full')
        return
      }
      if (e.key === 'F10') {
        e.preventDefault()
        setCurrentPage('설정')
        return
      }
      if (e.ctrlKey && /^[1-4]$/.test(e.key)) {
        e.preventDefault()
        const idx = parseInt(e.key, 10) - 1
        const pages = ['프로젝트', '일정목록', '메일', '캔버스'] as const
        setCurrentPage(pages[idx])
        return
      }
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('app:focus-search'))
        return
      }
      if (shouldSkipShortcut()) return
      if (e.key === 'Tab') {
        e.preventDefault()
        setCurrentPage((prev) => {
          if (prev === '설정') return PAGE_ORDER[0]
          const idx = PAGE_ORDER.indexOf(prev as (typeof PAGE_ORDER)[number])
          const nextIdx = idx >= 0 ? (idx + 1) % PAGE_ORDER.length : 0
          return PAGE_ORDER[nextIdx]
        })
      } else if (e.key === 'Enter') {
        e.preventDefault()
        bottomInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [currentPage])

  const handlePageChange = useCallback((page: string) => {
    setCurrentPage(page)
    clearOnPageChange(page)
  }, [clearOnPageChange])

  return (
    <div className="h-screen flex flex-col bg-surface-bg overflow-hidden select-none">
      {settings.voiceMonitoringEnabled && (
        <Suspense fallback={null}>
          <VoiceCaptureBridge />
        </Suspense>
      )}
      <Header
        currentPage={currentPage}
        onPageChange={handlePageChange}
        taskNewCount={newTaskCount}
        unreadProject={unreadProject}
        unreadTask={unreadTask}
        unreadSchedule={unreadSchedule}
      />

      <div className="flex-1 flex overflow-hidden relative">
        {viewMode === 'split' ? (
          <>
            <div
              className="h-full overflow-hidden flex-shrink-0 min-w-0 flex flex-col"
              style={{ width: `${leftWidth * 100}%` }}
            >
              <div className="flex-1 min-h-0 bg-surface-bg overflow-auto">
                <PageContent
                  page={currentPage}
                  viewMode={viewMode}
                  taskKeyword={taskKeyword}
                  setTaskKeyword={setTaskKeyword}
                  taskStartDate={taskStartDate}
                  setTaskStartDate={setTaskStartDate}
                  taskEndDate={taskEndDate}
                  setTaskEndDate={setTaskEndDate}
                  taskStatusFilter={taskStatusFilter}
                  setTaskStatusFilter={setTaskStatusFilter}
                  onSendChatMessage={handleSendChatMessage}
                  selectedProjectId={selectedProjectId}
                  onSelectedProjectChange={setSelectedProjectId}
                  calendarMode={calendarMode}
                  onCalendarModeChange={setCalendarMode}
                />
              </div>
            </div>
            <div
              className="group w-2 flex-shrink-0 cursor-col-resize flex justify-center items-center"
              onMouseDown={handleMouseDown}
              title="드래그하여 너비 조절"
            >
              <div
                className={`w-[6px] h-[10%] rounded-full transition-[background-color] duration-200 ease-out ${
                  isDragging ? 'bg-black/10' : 'bg-transparent group-hover:bg-black/10'
                }`}
              />
            </div>
            <div
              className="flex-1 min-w-0 overflow-hidden"
              style={{ width: `${(1 - leftWidth) * 100}%` }}
            >
              <ChatPanel messages={chatMessages} loading={chatLoading} loadingMore={chatLoadingMore} hasMore={chatHasMore} onLoadMoreOlder={loadMoreOlder} error={chatError} isAiTyping={isAiTyping} />
            </div>
          </>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 flex flex-col bg-surface-bg overflow-auto">
              <PageContent
                  page={currentPage}
                  viewMode={viewMode}
                  taskKeyword={taskKeyword}
                  setTaskKeyword={setTaskKeyword}
                  taskStartDate={taskStartDate}
                  setTaskStartDate={setTaskStartDate}
                  taskEndDate={taskEndDate}
                  setTaskEndDate={setTaskEndDate}
                  taskStatusFilter={taskStatusFilter}
                  setTaskStatusFilter={setTaskStatusFilter}
                  onSendChatMessage={handleSendChatMessage}
                  selectedProjectId={selectedProjectId}
                  onSelectedProjectChange={setSelectedProjectId}
                  calendarMode={calendarMode}
                  onCalendarModeChange={setCalendarMode}
                />
            </div>
            <FloatingChatButton onClick={() => setChatOpen(true)} hasNotification={hasUnread} />
          </div>
        )}
      </div>

      <BottomBar
        ref={bottomInputRef}
        viewMode={viewMode}
        onModeToggle={() => setViewMode((m) => (m === 'split' ? 'full' : 'split'))}
        onSettingsClick={() => setCurrentPage((p) => (p === '설정' ? prevPageBeforeSettingsRef.current : '설정'))}
        settingsActive={currentPage === '설정'}
        onQuickCommand={() => {}}
        onSendChatMessage={handleSendChatMessage}
        onSendWithAttachments={sendMessageWithAttachments}
        quickCommand={quickCommand}
        setQuickCommand={setQuickCommand}
        chatOpen={chatOpen}
        attachments={attachments}
        onAddAttachments={addAttachments}
        onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
        onClearAttachments={() => setAttachments([])}
        voiceMonitoringEnabled={settings.voiceMonitoringEnabled}
        isVoiceRecording={isVoiceRecording}
        onRecordPress={() => window.electronAPI?.sendRecordButtonPress?.()}
        onRecordStop={() => window.electronAPI?.sendRecordStop?.()}
        onVoiceMonitoringOn={() => update('voiceMonitoringEnabled', true)}
        onVoiceMonitoringOff={() => update('voiceMonitoringEnabled', false)}
      />

      <ChatPopup
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        onOpen={() => markChatAsRead()}
        messages={chatMessages}
        loadingMore={chatLoadingMore}
        hasMore={chatHasMore}
        onLoadMoreOlder={loadMoreOlder}
        isAiTyping={isAiTyping}
      />

      {chatNotificationOverlayOpen && (
        <ChatNotificationOverlay
          settings={settings}
          onClose={() => setChatNotificationOverlayOpen(false)}
        />
      )}

      {taskNotificationOverlayOpen && (
        <TaskNotificationOverlay
          count={newTaskCount}
          settings={settings}
          onClose={() => setTaskNotificationOverlayOpen(false)}
          onClick={() => {
            setCurrentPage('프로젝트')
            clearNewTaskCount()
            clearOnPageChange('프로젝트')
            window.electronAPI?.focusWindow?.()
          }}
        />
      )}

      {projectNotificationOverlayOpen && (
        <GenericNotificationOverlay
          title="프로젝트 알림"
          body="새로운 프로젝트가 등록되었습니다."
          settings={settings}
          onClose={() => setProjectNotificationOverlayOpen(false)}
          onClick={() => {
            setCurrentPage('프로젝트')
            clearOnPageChange('프로젝트')
            window.electronAPI?.focusWindow?.()
          }}
        />
      )}

      {scheduleNotificationOverlayOpen && (
        <GenericNotificationOverlay
          title="일정 알림"
          body="새로운 일정이 등록되었습니다."
          settings={settings}
          onClose={() => setScheduleNotificationOverlayOpen(false)}
          onClick={() => {
            setCurrentPage('일정목록')
            clearOnPageChange('일정목록')
            window.electronAPI?.focusWindow?.()
          }}
        />
      )}

      {mailNotificationOverlayOpen && (
        <GenericNotificationOverlay
          title="메일 알림"
          body="새로운 메일이 도착했습니다."
          settings={settings}
          onClose={() => setMailNotificationOverlayOpen(false)}
          onClick={() => {
            setCurrentPage('메일')
            clearOnPageChange('메일')
            window.electronAPI?.focusWindow?.()
          }}
        />
      )}
    </div>
  )
}
