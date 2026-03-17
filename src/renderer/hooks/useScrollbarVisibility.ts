import { useRef, useEffect } from 'react'

export function useScrollbarVisibility<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const show = () => {
      el.setAttribute('data-show-scrollbar', 'true')
      clearTimeout(timeoutRef.current)
    }

    const scheduleHide = () => {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => {
        el.removeAttribute('data-show-scrollbar')
      }, 800)
    }

    const onScroll = () => {
      show()
      scheduleHide()
    }

    const onMouseEnter = () => show()
    const onMouseLeave = () => scheduleHide()

    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('mouseenter', onMouseEnter)
    el.addEventListener('mouseleave', onMouseLeave)

    return () => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('mouseenter', onMouseEnter)
      el.removeEventListener('mouseleave', onMouseLeave)
      clearTimeout(timeoutRef.current)
    }
  }, [])

  return ref
}
