import { Fragment, useRef, useState } from 'react'
import { usePageRevealed } from '../context/TransitionContext'
import { useReached } from '../hooks/useReached'
import { useTungstenReady } from '../hooks/useTungstenReady'

interface Props {
  as: 'h1' | 'h2'
  text: string
  /** The element that scrolls. The roll starts when the heading scrolls into it. */
  scrollRef: React.RefObject<HTMLElement>
  /** Pause before the first word. */
  delayMs?: number
  style?: React.CSSProperties
}

/** Much shorter than the roll itself (see .roll-word in index.css), so the words overlap. */
const WORD_STAGGER_MS = 70
/** Start once the heading is a little way up the screen, not at its very edge. */
const START_MARGIN = '0px 0px -10% 0px'

/** A Tungsten heading whose words roll up, overlapping, with the move from the Pick'ems cards. */
export default function RollHeading({ as: Tag, text, scrollRef, delayMs = 0, style }: Props) {
  const ref = useRef<HTMLHeadingElement>(null)
  const reached = useReached(ref, scrollRef, START_MARGIN)
  const revealed = usePageRevealed()
  const fontReady = useTungstenReady()
  const rolling = reached && revealed && fontReady
  // Plain text again once the last word lands, so the browser draws it as sharply as any other text.
  const [settled, setSettled] = useState(false)

  if (settled) return <Tag className="font-tungsten" style={style}>{text}</Tag>

  const words = text.split(' ')
  return (
    <Tag ref={ref} className={`font-tungsten ${rolling ? 'is-rolling' : ''}`} style={style}>
      {words.map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="roll-mask">
            <span
              className="roll-word"
              style={{ animationDelay: `${delayMs + i * WORD_STAGGER_MS}ms` }}
              onAnimationEnd={i === words.length - 1 ? () => setSettled(true) : undefined}
            >
              {word}
            </span>
          </span>
        </Fragment>
      ))}
    </Tag>
  )
}
