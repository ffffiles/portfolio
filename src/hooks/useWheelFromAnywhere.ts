import { useEffect, type RefObject } from 'react'

const PX_PER_LINE = 16

/**
 * Lets the mouse wheel scroll an element while the pointer is outside its content. The home page
 * needs this in short windows, where most of the screen is the drawing canvas behind the content.
 */
export function useWheelFromAnywhere(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    function onWheel(e: WheelEvent) {
      const el = ref.current
      // Over the content itself the browser already scrolls; ctrl + wheel is pinch zoom.
      if (!el || e.ctrlKey || el.contains(e.target as Node)) return
      el.scrollBy({ top: e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * PX_PER_LINE : e.deltaY })
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    return () => window.removeEventListener('wheel', onWheel)
  }, [ref])
}
