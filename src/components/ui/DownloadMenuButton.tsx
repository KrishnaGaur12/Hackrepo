import React, { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowDownToLine, ChevronDown, Download, Laptop, Monitor, Terminal } from 'lucide-react'

export type DownloadPlatform = 'windows' | 'mac' | 'linux'

interface DownloadMenuButtonProps {
  variant?: 'dark' | 'primary'
  align?: 'left' | 'right'
  size?: 'sm' | 'md'
  className?: string
  onSelectPlatform?: (platform: DownloadPlatform) => void
}

const EASE_CALM = [0.2, 0.8, 0.2, 1] as const

export const DownloadMenuButton: React.FC<DownloadMenuButtonProps> = ({
  variant = 'primary',
  align = 'left',
  size = 'md',
  className = '',
  onSelectPlatform
}) => {
  const reducedMotion = Boolean(useReducedMotion())
  const containerRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<number | null>(null)
  const menuId = useId()

  const [hoverOpen, setHoverOpen] = useState(false)
  const [clickPinned, setClickPinned] = useState(false)
  const isOpen = hoverOpen || clickPinned

  const closeAll = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setHoverOpen(false)
    setClickPinned(false)
  }

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeAll()
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
    }
  }, [])

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setHoverOpen(true)
  }

  const handleMouseLeave = () => {
    if (clickPinned) return
    closeTimerRef.current = window.setTimeout(() => {
      setHoverOpen(false)
    }, 120)
  }

  const handleTriggerClick = () => {
    if (clickPinned) {
      closeAll()
    } else {
      setClickPinned(true)
    }
  }

  const variantClass = variant === 'dark' ? 'onrecord-btn-dark' : 'onrecord-btn-primary'
  const paddingClass =
    size === 'sm' ? 'px-3.5 py-1.5 text-xs gap-1.5' : 'px-5 py-2.5 text-xs sm:text-sm gap-2'

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative inline-block ${className}`}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={handleTriggerClick}
        className={`onrecord-btn ${variantClass} inline-flex items-center font-semibold ${paddingClass}`}
      >
        <Download size={size === 'sm' ? 12 : 14} aria-hidden="true" />
        <span>Download</span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <div
            className={`absolute top-full mt-2 z-50 w-64 max-w-[calc(100vw-2rem)] ${
              align === 'right'
                ? 'left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0'
                : 'left-0'
            }`}
          >
            <motion.div
              id={menuId}
              role="menu"
              aria-label="Download options"
              initial={reducedMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: EASE_CALM }}
              className="w-full rounded-2xl p-1.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                boxShadow: 'var(--shadow-toast)'
              }}
            >
            <a
              role="menuitem"
              href="/downloads/vaartanotes-desktop.exe"
              download="vaartanotes-desktop.exe"
              onClick={() => {
                closeAll()
                onSelectPlatform?.('windows')
              }}
              className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left no-underline transition-colors hover:bg-[var(--cta-lavender)]"
              style={{ color: 'var(--text-primary)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--bg-dark-charcoal)',
                    color: 'var(--text-on-dark)'
                  }}
                >
                  <Monitor size={13} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">Download for Windows</p>
                  <p className="text-[11px] leading-tight" style={{ color: 'var(--text-muted)' }}>
                    Windows 10/11 · .exe
                  </p>
                </div>
              </div>
              <ArrowDownToLine size={13} aria-hidden="true" style={{ color: 'var(--text-primary)' }} />
            </a>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeAll()
                onSelectPlatform?.('mac')
              }}
              className="mt-0.5 flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface)]"
              style={{ color: 'var(--text-primary)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <Laptop size={13} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight">Download for Mac</p>
                  <p className="text-[11px] leading-tight" style={{ color: 'var(--text-muted)' }}>
                    macOS universal
                  </p>
                </div>
              </div>
              <span
                className="mono-tag px-1.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-muted)'
                }}
              >
                Soon
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeAll()
                onSelectPlatform?.('linux')
              }}
              className="mt-0.5 flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-surface)]"
              style={{ color: 'var(--text-primary)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <Terminal size={13} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium leading-tight">Download for Linux</p>
                  <p className="text-[11px] leading-tight" style={{ color: 'var(--text-muted)' }}>
                    AppImage · x64
                  </p>
                </div>
              </div>
              <span
                className="mono-tag px-1.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-muted)'
                }}
              >
                Soon
              </span>
            </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
