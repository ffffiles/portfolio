import { useEffect, useState, type RefObject } from 'react'

/**
 * True once an element has come within `margin` of the visible part of a scrolling container.
 * It stays true after that, so scrolling away and back doesn't start things over.
 */
export function useReached(
  ref: RefObject<HTMLElement>,
  scrollRef: RefObject<HTMLElement>,
  margin: string,
): boolean {
  const [reached, setReached] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        setReached(true)
        obs.disconnect()
      },
      { root: scrollRef.current, rootMargin: margin }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [ref, scrollRef, margin])

  return reached
}
