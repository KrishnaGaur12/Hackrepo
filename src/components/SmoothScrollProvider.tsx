import React, { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

export const SmoothScrollProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation()
  const lenisRef = useRef<Lenis | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const winMode = params.get('window')
    if (winMode === 'overlay' || winMode === 'pill') return

    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.09,
      smoothWheel: true,
      anchors: { offset: -96 },
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
      respectReducedMotion: true
    })

    lenisRef.current = lenis
    return () => {
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  useEffect(() => {
    const lenis = lenisRef.current
    if (!lenis) return

    if (location.hash) {
      const targetHash = location.hash
      const timer = window.setTimeout(() => {
        lenis.scrollTo(targetHash, { offset: -96 })
      }, 220)
      return () => window.clearTimeout(timer)
    }

    lenis.scrollTo(0, { immediate: true })
    return undefined
  }, [location.pathname, location.hash])

  return <>{children}</>
}
