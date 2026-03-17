import ChatContent from './ChatContent'
import type { ChatMessage } from './ChatContent'

interface ChatPanelProps {
  messages: ChatMessage[]
  loading?: boolean
  loadingMore?: boolean
  hasMore?: boolean
  onLoadMoreOlder?: () => void
  error?: Error | null
  isAiTyping?: boolean
}

export default function ChatPanel({ messages, loading, loadingMore, hasMore, onLoadMoreOlder, error, isAiTyping }: ChatPanelProps) {
  return (
    <div className="flex flex-col h-full bg-white dark:bg-surface-bg relative">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-surface-bg/80 z-10">
          <span className="text-sm text-gray-500">메시지 불러오는 중...</span>
        </div>
      )}
      {error && !loading && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 text-sm border-b border-red-100 dark:border-red-900/40">
          {error.message}
        </div>
      )}
      <ChatContent
        messages={messages}
        isAiTyping={isAiTyping}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMoreOlder={onLoadMoreOlder}
      />
    </div>
  )
}
