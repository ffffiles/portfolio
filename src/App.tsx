import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { TransitionProvider } from './context/TransitionContext'
import PageLoader from './components/PageLoader'
import PortfolioPage from './pages/PortfolioPage'

const CaseStudyPage = lazy(() => import('./pages/CaseStudyPage'))

/** Sits beside the routes inside Suspense, so it only mounts once the route's code has loaded. */
function RouteReady({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady])
  return null
}

export default function App() {
  const [contentReady, setContentReady] = useState(false)
  const handleReady = useCallback(() => setContentReady(true), [])

  return (
    <BrowserRouter>
      <PageLoader contentReady={contentReady} />
      <TransitionProvider>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<PortfolioPage />} />
            <Route path="/case/:id" element={<CaseStudyPage />} />
          </Routes>
          <RouteReady onReady={handleReady} />
        </Suspense>
      </TransitionProvider>
    </BrowserRouter>
  )
}
