import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronUp, Pause, ShieldCheck } from 'lucide-react'
import type { RecorderStatus } from '@/bridge/schemas'
import { formatDuration } from '@/bridge/mockBridge'

export interface PillProps {
  status: RecorderStatus
  elapsedSeconds: number
  offlineMode: boolean
  onRestore: () => void
  className?: string
}

export const Pill: React.FC<PillProps> = ({
  status,
  elapsedSeconds,
  offlineMode,
  onRestore,
  className = ''
}) => {
  const reducedMotion = useReducedMotion()
  const isPaused = status === 'paused'

  return (
    <motion.button
      type="button"
      onClick={onRestore}
      aria-label="Restore live transcript overlay"
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
      transition={{ duration: reducedMotion ? 0.1 : 0.18, ease: [0.2, 0.8, 0.2, 1] }}
      className={`onrecord-btn inline-flex items-center gap-2.5 px-3.5 py-2 onrecord-pill ${className}`}
      style={{
        backgroundColor: isPaused ? 'var(--bg-dark-forest)' : 'var(--bg-dark-charcoal)',
        border: '1.5px solid var(--border-strong)',
        boxShadow: 'var(--shadow-tactile)',
        color: 'var(--text-on-dark)'
      }}
    >
      {isPaused ? (
        <Pause size={13} style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
      ) : (
        <motion.span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full shrink-0"
          style={{ backgroundColor: 'var(--accent-coral)' }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: [1, 0.3, 1] }}
          transition={
            reducedMotion ? undefined : { duration: 1, repeat: Infinity, ease: 'easeInOut' }
          }
        />
      )}

      <span
        className="font-mono-tabular text-xs font-semibold"
        style={{ color: isPaused ? 'var(--accent-amber)' : 'var(--text-on-dark)' }}
      >
        {isPaused ? 'PAUSED' : 'REC'} {formatDuration(elapsedSeconds)}
      </span>

      {offlineMode && (
        <span
          className="mono-tag inline-flex items-center gap-1 px-2 py-0.5 onrecord-pill"
          style={{
            backgroundColor: 'var(--accent-mint)',
            color: 'var(--text-primary)'
          }}
        >
          <ShieldCheck size={11} aria-hidden="true" />
          <span>Offline</span>
        </span>
      )}

      <ChevronUp size={14} style={{ color: 'var(--text-on-dark-muted)' }} aria-hidden="true" />
    </motion.button>
  )
}
