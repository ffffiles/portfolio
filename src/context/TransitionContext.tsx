import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageTransitionOverlay, {
  type PageTransitionOverlayHandle,
} from '../components/PageTransitionOverlay'

interface TransitionContextValue {
  transitionTo: (path: string) => void
  /** False while the page loader or a page transition is covering the page. */
  revealed: boolean
}

const TransitionContext = createContext<TransitionContextValue>({
  transitionTo: () => {},
  revealed: true,
})

/** How far into the squares fading out the page shows enough to start its entrance. */
const SHOWS_THROUGH_MS = 250

interface ProviderProps {
  /** True once the first-load ripple has started to uncover the page. */
  loaderOpen: boolean
  children: React.ReactNode
}

export function TransitionProvider({ loaderOpen, children }: ProviderProps) {
  const navigate = useNavigate()
  const overlayRef = useRef<PageTransitionOverlayHandle>(null)
  const isTransitioning = useRef(false)
  const [covered, setCovered] = useState(false)

  const transitionTo = useCallback(
    async (path: string) => {
      if (isTransitioning.current) return
      isTransitioning.current = true
      const overlay = overlayRef.current
      let showing: ReturnType<typeof setTimeout> | undefined
      try {
        if (overlay) {
          await overlay.enter()
          setCovered(true)
          navigate(path)
          // Brief pause to let React render the new route before revealing it
          await new Promise<void>((r) => setTimeout(r, 50))
          showing = setTimeout(() => setCovered(false), SHOWS_THROUGH_MS)
          await overlay.exit()
        } else {
          navigate(path)
        }
      } finally {
        clearTimeout(showing)
        setCovered(false)
        isTransitioning.current = false
      }
    },
    [navigate]
  )

  const value = useMemo(
    () => ({ transitionTo, revealed: loaderOpen && !covered }),
    [transitionTo, loaderOpen, covered]
  )

  return (
    <TransitionContext.Provider value={value}>
      <PageTransitionOverlay ref={overlayRef} />
      {children}
    </TransitionContext.Provider>
  )
}

/** Use inside any component to trigger an animated page navigation. */
export function useTransitionNavigate() {
  return useContext(TransitionContext).transitionTo
}

/** True when nothing covers the page, so entrance animations can be seen. */
export function usePageRevealed() {
  return useContext(TransitionContext).revealed
}
