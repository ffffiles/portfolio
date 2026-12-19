import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  BLUR_LAYERS, COVER_RGB, FALLBACK_FADE_MS, FRONT_WIDTH, MAX_WAIT_MS, OPEN_AT_FRONT, REVEAL_MS, frontAt,
} from './constants'
import { createRippleVeil, type RippleVeil } from './rippleVeil'
import { whenPageReady } from './whenPageReady'

interface Props {
  /** True once the first route has rendered. */
  contentReady: boolean
  /** Called once the page starts to show through. */
  onOpen: () => void
}

type Phase = 'covered' | 'revealing' | 'done'

const LOADING_CLASS = 'page-loading'
const FILL = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function blurStyle({ blur, from, to }: (typeof BLUR_LAYERS)[number]): React.CSSProperties {
  const stop = (x: number) => `calc((var(--front) + ${x * FRONT_WIDTH}) * var(--reach))`
  const mask = `radial-gradient(circle at 0 0, transparent ${stop(from)}, #000 ${stop(to)})`
  return {
    ...FILL,
    backdropFilter: `blur(${blur}px)`,
    WebkitBackdropFilter: `blur(${blur}px)`,
    maskImage: mask,
    WebkitMaskImage: mask,
  }
}

/** Covers the first page load, then washes it in with a single ripple from the top-left. */
export default function PageLoader({ contentReady, onOpen }: Props) {
  const [phase, setPhase] = useState<Phase>(() => (prefersReducedMotion() ? 'done' : 'covered'))
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // The ripple is the entrance, so the page's own entrance animations finish instantly behind it.
  useLayoutEffect(() => {
    if (phase === 'done') return
    document.documentElement.classList.add(LOADING_CLASS)
    return () => document.documentElement.classList.remove(LOADING_CLASS)
  }, [phase])

  useEffect(() => {
    if (phase === 'done') onOpen() // reduced motion or no WebGL: there was no ripple to wait for
  }, [phase, onOpen])

  const reveal = () => setPhase((p) => (p === 'covered' ? 'revealing' : p))

  useEffect(() => {
    const timer = setTimeout(reveal, MAX_WAIT_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!contentReady) return
    let cancelled = false
    whenPageReady()
      .catch((err) => console.error('PageLoader: could not check page assets', err))
      .then(() => { if (!cancelled) reveal() })
    return () => { cancelled = true }
  }, [contentReady])

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (phase !== 'revealing' || !root || !canvas) return

    let veil: RippleVeil
    try {
      veil = createRippleVeil(canvas)
    } catch (err) {
      console.warn('PageLoader: falling back to a fade', err)
      root.style.transition = `opacity ${FALLBACK_FADE_MS}ms ease`
      root.style.opacity = '0'
      const timer = setTimeout(() => setPhase('done'), FALLBACK_FADE_MS)
      return () => clearTimeout(timer)
    }

    let frame = 0
    let start: number | null = null
    const tick = (now: number) => {
      start ??= now
      const t = Math.min(1, (now - start) / REVEAL_MS)
      const front = frontAt(t)
      root.style.setProperty('--front', String(front))
      root.style.setProperty('--reach', `${Math.hypot(root.clientWidth, root.clientHeight)}px`)
      veil.draw(t, front)
      root.style.background = 'none' // the canvas is the cover from here on
      if (front >= OPEN_AT_FRONT) onOpen()
      if (t < 1) frame = requestAnimationFrame(tick)
      else setPhase('done')
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase, onOpen])

  if (phase === 'done') return null

  return (
    <div
      ref={rootRef}
      aria-hidden
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        pointerEvents: 'none',
        background: `rgb(${COVER_RGB.join(' ')})`,
      }}
    >
      {phase === 'revealing' && BLUR_LAYERS.map((layer) => (
        <div key={layer.blur} style={blurStyle(layer)} />
      ))}
      <canvas ref={canvasRef} style={FILL} />
    </div>
  )
}
