import { useState, useCallback, useEffect, useRef } from 'react'
import {
  getChatId,
  fetchMessages,
  insertMessage,
  subscribeToMessages,
  dbToChatMessage,
  type DbMessage,
} from '../lib/messages'
import { uploadEncryptedFile, insertMessageAsset, getAssetTypeFromFile } from '../lib/messagesAssets'
import type { ChatMessage } from '../components/ChatContent'
import { useSettingsContext } from '../contexts/SettingsContext'

const DEFAULT_SENDER_ID = 'a4ff5a42-3805-4ba9-9176-73b2900bc76e'

const ANIM_INTERVAL_MS = 500
const ANIM_BATCH_SIZE = 1

type StreamState = {
  fullText: string
  tokens: string[]
  tokenIndex: number
  timerId: ReturnType<typeof setInterval> | null
  isAnimating: boolean
  isCompleted?: boolean
  isError?: boolean
}

function tokenize(text: string): string[] {
  if (!text) return []
  const parts: string[] = []
  const re = /[^\s\n]+|\n|\s+/g
  let m
  while ((m = re.exec(text)) !== null) {
    parts.push(m[0])
  }
  return parts
}

function toChatMessage(row: DbMessage): ChatMessage {
  const isUser = row.sender_id === DEFAULT_SENDER_ID
  const m = dbToChatMessage(row, isUser)
  return {
    id: m.id,
    isUser: m.isUser,
    content: m.content,
    time: m.time,
    read: m.read,
    isThought: m.isThought,
    usedModel: m.usedModel,
    totalTokens: m.totalTokens,
    created_at: m.created_at,
  }
}

export interface UseChatMessagesOptions {
  onNewMessage?: (message: ChatMessage) => void
}

const LOAD_MORE_LIMIT = 20

export interface UseChatMessagesResult {
  messages: ChatMessage[]
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: Error | null
  isAiTyping: boolean
  sendMessage: (content: string) => Promise<void>
  sendMessageWithImage: (content: string, imageBlob: Blob) => Promise<void>
  sendMessageWithAttachments: (content: string, files: (File | Blob)[]) => Promise<void>
  refresh: () => Promise<void>
  loadMoreOlder: () => Promise<void>
  /** broadcast로 수신한 상대 메시지 처리 (useChatRealtimeBroadcast에서 호출) */
  handleCounterpartBroadcast: (payload: Record<string, unknown>) => void
}

export function useChatMessages(options?: UseChatMessagesOptions): UseChatMessagesResult {
  const { settings } = useSettingsContext()
  const onNewMessageRef = useRef(options?.onNewMessage)
  onNewMessageRef.current = options?.onNewMessage
  const errorIdsRef = useRef<Set<string>>(new Set())
  const completedIdsRef = useRef<Set<string>>(new Set())
  const broadcastIdsRef = useRef<Set<string>>(new Set())
  const streamRef = useRef<Map<string, StreamState>>(new Map())
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [isAiTyping, setIsAiTyping] = useState(false)
  const isAiTypingRef = useRef(false)
  isAiTypingRef.current = isAiTyping

  const limit = Math.max(1, Math.min(100, settings.chatInitialLoadLimit ?? 20))

  const LOAD_TIMEOUT_MS = 15000
  const load = useCallback(async () => {
    const chatId = getChatId()
    setLoading(true)
    setError(null)
    setHasMore(true)
    try {
      const timeout = new Promise<{ data: never[]; error: Error }>((_, reject) =>
        setTimeout(() => reject(new Error('메시지 불러오기 시간 초과 (15초)')), LOAD_TIMEOUT_MS)
      )
      const { data, error: err } = await Promise.race([
        fetchMessages(chatId, { limit }),
        timeout,
      ])
      if (err) {
        setError(err)
        setMessages([])
        return
      }
      setMessages(data.map(toChatMessage))
      setHasMore(data.length >= limit)
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e))
      setError(err)
      setMessages([])
    } finally {
      setLoading(false)
    }
  }, [limit])

  const loadMoreOlder = useCallback(async () => {
    const chatId = getChatId()
    const oldest = messages.find((m) => m.created_at)
    if (!oldest?.created_at) return
    setLoadingMore(true)
    try {
      const { data, error: err } = await fetchMessages(chatId, {
        limit: LOAD_MORE_LIMIT,
        before: oldest.created_at,
      })
      if (err) {
        setError(err)
        return
      }
      const newMsgs = data.map(toChatMessage)
      setMessages((prev) => [...newMsgs, ...prev])
      setHasMore(newMsgs.length >= LOAD_MORE_LIMIT)
    } finally {
      setLoadingMore(false)
    }
  }, [messages])

  const sendMessage = useCallback(async (content: string) => {
    const trimmed = content.trim()
    if (!trimmed) return
    const chatId = getChatId()
    const { data, error: err } = await insertMessage({
      chat_id: chatId,
      sender_id: DEFAULT_SENDER_ID,
      content: trimmed,
    })
    if (err) {
      setError(err)
      return
    }
    if (data) {
      const msg = toChatMessage(data)
      setMessages((prev) => [...prev, msg])
      setIsAiTyping(true)
    }
  }, [])

  const sendMessageWithAttachments = useCallback(async (content: string, files: (File | Blob)[]) => {
    if (files.length === 0) return
    const chatId = getChatId()
    const textContent = content.trim() || '첨부파일'

    const uploadResults: { storageUrl: string; encryptedDek: string; assetType: ReturnType<typeof getAssetTypeFromFile>; filename: string }[] = []
    for (const file of files) {
      const uploadResult = await uploadEncryptedFile(file)
      if (!uploadResult) {
        const err = new Error('파일 암호화/업로드 실패')
        setError(err)
        throw err
      }
      uploadResults.push({
        storageUrl: uploadResult.storageUrl,
        encryptedDek: uploadResult.encryptedDek,
        assetType: getAssetTypeFromFile(file),
        filename: file instanceof File ? file.name : 'image.png',
      })
    }

    const { data: msgData, error: msgErr } = await insertMessage(
      {
        chat_id: chatId,
        sender_id: DEFAULT_SENDER_ID,
        content: textContent,
      },
      { workerManager: '뚜브릿지', isAssets: true }
    )
    if (msgErr || !msgData) {
      const err = msgErr ?? new Error('메시지 등록 실패')
      setError(err)
      throw err
    }

    for (const u of uploadResults) {
      const assetResult = await insertMessageAsset({
        messageId: msgData.id,
        assetType: u.assetType,
        storageUrl: u.storageUrl,
        encryptedDek: u.encryptedDek,
        filename: u.filename,
        isSecurity: true,
      })
      if (!assetResult) {
        const err = new Error('메시지 에셋 등록 실패')
        setError(err)
        throw err
      }
    }

    const msg = toChatMessage(msgData)
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
    setIsAiTyping(true)
  }, [])

  const sendMessageWithImage = useCallback(
    async (content: string, imageBlob: Blob) => sendMessageWithAttachments(content, [imageBlob]),
    [sendMessageWithAttachments]
  )

  const refresh = useCallback(() => load(), [load])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    try {
      const chatId = getChatId()
      const unsubscribe = subscribeToMessages(chatId, (row) => {
        const isFromUser = row.sender_id === DEFAULT_SENDER_ID
        if (isFromUser) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev
            return [...prev, toChatMessage(row)]
          })
        } else {
          completedIdsRef.current.add(row.id)
          const st = streamRef.current.get(row.id)
          if (st?.timerId) {
            clearInterval(st.timerId)
          }
          streamRef.current.delete(row.id)
          const msg = toChatMessage(row)
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === msg.id)
            if (idx >= 0) {
              const next = [...prev]
              next[idx] = { ...msg }
              return next
            }
            onNewMessageRef.current?.(msg)
            return [...prev, msg]
          })
          setIsAiTyping(false)
        }
      })
      return unsubscribe
    } catch (e) {
      return () => {}
    }
  }, [])

  const handleCounterpartBroadcast = useCallback((payload: Record<string, unknown>) => {
    const data = (payload.data ?? payload) as Record<string, unknown>
    const id = String(data.id ?? '')
    if (!id) return

    const type = String(data.type ?? 'partial')
    const VALID_TYPES = ['partial', 'typing', 'done', 'error'] as const
    if (!VALID_TYPES.includes(type as (typeof VALID_TYPES)[number])) return


    broadcastIdsRef.current.add(id)
    const text = String(data.text ?? data.content ?? '')

    if (errorIdsRef.current.has(id)) {
      if (type !== 'error') return
    }
    if (completedIdsRef.current.has(id)) return
    if (type === 'done') {
      completedIdsRef.current.add(id)
    }

    const date = data.created_at ? new Date(String(data.created_at)) : new Date()
    const timeStr = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

    if (type === 'error') {
      errorIdsRef.current.add(id)
      const st = streamRef.current.get(id)
      if (st?.timerId) clearInterval(st.timerId)
      streamRef.current.delete(id)
      setIsAiTyping(false)
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === id)
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = { ...next[idx], isError: true, content: prev[idx].content || '요청 실패' }
          return next
        }
        onNewMessageRef.current?.({ id, isUser: false, content: '요청 실패', time: '', read: true, isError: true })
        return [...prev, { id, isUser: false, content: '요청 실패', time: '', read: true, isError: true }]
      })
      return
    }

    if (type === 'done') {
      const st = streamRef.current.get(id)
      if (st?.timerId) clearInterval(st.timerId)
      if (st?.fullText) {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === id)
          if (idx >= 0) {
            const next = [...prev]
            next[idx] = { ...next[idx], content: st.fullText, isTypingPlaceholder: false }
            return next
          }
          return prev
        })
      }
      streamRef.current.delete(id)
      setIsAiTyping(false)
      return
    }

    if (type === 'typing') {
      setIsAiTyping(true)
      if (!streamRef.current.has(id)) {
        const placeholder: ChatMessage = {
          id,
          isUser: false,
          content: '생각중',
          time: timeStr,
          read: true,
          isTypingPlaceholder: true,
        }
        setMessages((prev) => {
          if (prev.some((m) => m.id === id)) return prev
          onNewMessageRef.current?.(placeholder)
          return [...prev, placeholder]
        })
      }
      return
    }

    if (type === 'partial') {
      const seqVal = data.seq
      if (typeof seqVal === 'number' && seqVal !== 0) return
      setIsAiTyping(true)

      let st = streamRef.current.get(id)
      if (st?.fullText && st.isAnimating) return
      if (st?.timerId) clearInterval(st.timerId)

      const fullText = text
      const tokens = tokenize(fullText)
      st = {
        fullText,
        tokens,
        tokenIndex: 0,
        timerId: null,
        isAnimating: false,
      }
      streamRef.current.set(id, st)

      if (tokens.length === 0) {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === id)
          const content = fullText || ' '
          if (idx >= 0) {
            const next = [...prev]
            next[idx] = { ...next[idx], content, isTypingPlaceholder: false }
            return next
          }
          onNewMessageRef.current?.({ id, isUser: false, content, time: timeStr, read: true })
          return [...prev, { id, isUser: false, content, time: timeStr, read: true }]
        })
        return
      }

      st.isAnimating = true
      const timerId = setInterval(() => {
        const s = streamRef.current.get(id)
        if (!s || !s.timerId) return
        const add = Math.min(ANIM_BATCH_SIZE, s.tokens.length - s.tokenIndex)
        if (add <= 0) {
          clearInterval(s.timerId)
          streamRef.current.set(id, { ...s, timerId: null, isAnimating: false })
          return
        }
        s.tokenIndex += add
        const displayText = s.tokens.slice(0, s.tokenIndex).join('')
        streamRef.current.set(id, { ...s, tokenIndex: s.tokenIndex })
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === id)
          if (idx >= 0) {
            const next = [...prev]
            next[idx] = { ...next[idx], content: displayText, isTypingPlaceholder: false }
            return next
          }
          return prev
        })
        if (s.tokenIndex >= s.tokens.length) {
          clearInterval(s.timerId)
          streamRef.current.set(id, { ...s, timerId: null, isAnimating: false })
        }
      }, ANIM_INTERVAL_MS)
      streamRef.current.set(id, { ...st, timerId, isAnimating: true })

      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === id)
        if (idx >= 0) return prev
        onNewMessageRef.current?.({
          id,
          isUser: false,
          content: '',
          time: timeStr,
          read: true,
          isTypingPlaceholder: false,
        })
        return [...prev, { id, isUser: false, content: '', time: timeStr, read: true }]
      })
    }
  }, [])

  return {
    messages,
    loading,
    loadingMore,
    hasMore,
    error,
    isAiTyping,
    sendMessage,
    sendMessageWithImage,
    sendMessageWithAttachments,
    refresh,
    loadMoreOlder,
    handleCounterpartBroadcast,
  }
}
