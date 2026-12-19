import { useEffect, useState } from 'react'

const FONT = '700 100px Tungsten'
/** Show the headings anyway after this long, as Pick'ems does. */
const FONT_WAIT_MS = 800

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** True once Tungsten has loaded, so a heading never changes font while it is rolling. */
export function useTungstenReady(): boolean {
  const [ready, setReady] = useState(() => document.fonts.check(FONT))

  useEffect(() => {
    if (ready) return
    let cancelled = false
    Promise.race([document.fonts.load(FONT), wait(FONT_WAIT_MS)])
      .catch((err) => console.warn('Tungsten did not load; headings use a fallback font', err))
      .then(() => { if (!cancelled) setReady(true) })
    return () => { cancelled = true }
  }, [ready])

  return ready
}
