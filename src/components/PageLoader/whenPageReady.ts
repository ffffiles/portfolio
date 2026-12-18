function isOnScreen(img: HTMLImageElement): boolean {
  const r = img.getBoundingClientRect()
  return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
}

function imageSettled(img: HTMLImageElement): Promise<void> {
  if (img.complete) return Promise.resolve()
  return new Promise((resolve) => {
    // A broken image should not block the page, so errors count as settled too.
    img.addEventListener('load', () => resolve(), { once: true })
    img.addEventListener('error', () => resolve(), { once: true })
  })
}

/** Resolves once the fonts and the images on the first screen have loaded. */
export async function whenPageReady(): Promise<void> {
  await Promise.all([
    document.fonts.ready,
    ...Array.from(document.images).filter(isOnScreen).map(imageSettled),
  ])
}
