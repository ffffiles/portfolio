import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { TransitionProvider } from './context/TransitionContext'
import PageLoader from './components/PageLoader'
import { VALORANT_HUD_META } from './data/pageMeta'
import NotFoundPage from './pages/NotFoundPage'
import PortfolioPage from './pages/PortfolioPage'

const CaseStudyPage = lazy(() => import('./pages/CaseStudyPage'))

/** Sits beside the routes inside Suspense, so it only mounts once the route's code has loaded. */
function RouteReady({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady])
  return null
}

export default function App() {
  const [contentReady, setContentReady] = useState(false)
  const [loaderOpen, setLoaderOpen] = useState(false)
  const handleReady = useCallback(() => setContentReady(true), [])
  const handleOpen = useCallback(() => setLoaderOpen(true), [])

  return (
    <BrowserRouter>
      <PageLoader contentReady={contentReady} onOpen={handleOpen} />
      <TransitionProvider loaderOpen={loaderOpen}>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<PortfolioPage />} />
            <Route path={VALORANT_HUD_META.path} element={<CaseStudyPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <RouteReady onReady={handleReady} />
        </Suspense>
      </TransitionProvider>
    </BrowserRouter>
  )
}
