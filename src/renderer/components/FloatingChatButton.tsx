interface FloatingChatButtonProps {
  onClick: () => void
  hasNotification?: boolean
}

export default function FloatingChatButton({ onClick, hasNotification = false }: FloatingChatButtonProps) {
  return (
    <button
      onClick={onClick}
      className="absolute bottom-4 right-4 w-14 h-14 bg-primary hover:bg-primary-dark rounded-full shadow-lg flex items-center justify-center text-white dark:text-[#0E0E0E] transition-colors z-40"
    >
      <svg className="icon-fixed-28" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
      {hasNotification && (
        <span className="absolute -top-0.5 -right-0.5 icon-fixed-16 bg-red-500 rounded-full border-2 border-white" />
      )}
    </button>
  )
}
