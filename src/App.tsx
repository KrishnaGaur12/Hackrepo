import React from 'react'
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AppTooltipProvider } from '@/components/ui/Primitives'
import { SmoothScrollProvider } from '@/components/SmoothScrollProvider'
import { ArchitecturePage, LandingPage, PrivacyPage } from '@/screens/Landing'
import { GalleryPage } from '@/screens/Gallery'
import { DesktopAppPage } from '@/screens/DesktopApp'

const AppRoutes: React.FC = () => {
  const isElectronFileProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'file:'
  const hasElectronWindowParam =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('window')

  const defaultElement = hasElectronWindowParam ? <DesktopAppPage /> : <LandingPage />

  return (
    <SmoothScrollProvider>
      <Routes>
        <Route path="/" element={defaultElement} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/architecture" element={<ArchitecturePage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/app" element={<DesktopAppPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SmoothScrollProvider>
  )
}

export const App: React.FC = () => (
  <MotionConfig reducedMotion="user">
    <AppTooltipProvider>
      {typeof window !== 'undefined' && window.location.protocol === 'file:' ? (
        <HashRouter>
          <AppRoutes />
        </HashRouter>
      ) : (
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      )}
    </AppTooltipProvider>
  </MotionConfig>
)

export default App
