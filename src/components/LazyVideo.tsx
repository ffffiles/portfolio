import { useRef } from 'react'
import { useReached } from '../hooks/useReached'

interface Props {
  src: string
  poster?: string
  style?: React.CSSProperties
  /** The element that scrolls. Distance is measured from its edges. */
  scrollRef: React.RefObject<HTMLElement>
  'aria-hidden'?: boolean
}

/** How far ahead of the visible area to start downloading, as a share of the screen. */
const LOAD_AHEAD = '25% 0px'

/** A silent, looping video that only downloads once the reader scrolls near it. */
export default function LazyVideo({ src, poster, style, scrollRef, 'aria-hidden': ariaHidden }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const near = useReached(videoRef, scrollRef, LOAD_AHEAD)

  return (
    <video
      ref={videoRef}
      src={near ? src : undefined}
      poster={poster}
      autoPlay loop muted playsInline
      style={style}
      aria-hidden={ariaHidden}
    />
  )
}
