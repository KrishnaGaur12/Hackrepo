import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, RotateCcw, Trash2, X } from 'lucide-react'
import type { ToastItem } from '@/bridge/schemas'

export interface ToastCardProps {
  toast: ToastItem
  revertRemainingSec?: number
  onDismiss?: (id: string) => void
  onAction?: (toast: ToastItem, actionKind?: 'primary' | 'secondary' | 'tertiary') => void
  staticPreview?: boolean
}

export const ToastCard: React.FC<ToastCardProps> = ({
  toast,
  revertRemainingSec = 52,
  onDismiss,
  onAction,
  staticPreview = false
}) => {
  const reducedMotion = useReducedMotion()
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    if (staticPreview || hovered || !onDismiss) return
    const timer = window.setTimeout(() => {
      onDismiss(toast.id)
    }, toast.durationMs)
    return () => window.clearTimeout(timer)
  }, [staticPreview, hovered, onDismiss, toast.id, toast.durationMs])

  const badgeBg =
    toast.variant === 'warning'
      ? 'var(--accent-amber)'
      : toast.variant === 'success'
        ? 'var(--accent-mint)'
        : toast.variant === 'receipt'
          ? 'var(--cta-lavender)'
          : 'var(--bg-surface)'

  const IconComponent =
    toast.variant === 'warning'
      ? AlertTriangle
      : toast.variant === 'success'
        ? CheckCircle2
        : toast.variant === 'receipt'
          ? Trash2
          : toast.variant === 'revert'
            ? RotateCcw
            : Info

  const isRevert = toast.variant === 'revert'
  const secVal = Math.max(0, Math.min(60, revertRemainingSec))
  const revertLabel = `Revert in 0:${String(secVal).padStart(2, '0')}`
  const ringCircumference = 2 * Math.PI * 8
  const ringOffset = ringCircumference * (1 - secVal / 60)

  return (
    <motion.div
      layout={!staticPreview}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      initial={staticPreview ? false : reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={staticPreview ? undefined : { opacity: 0 }}
      transition={{
        duration: reducedMotion ? 0.1 : 0.22,
        ease: [0.2, 0.8, 0.2, 1],
        layout: { duration: reducedMotion ? 0 : 0.16, ease: [0.2, 0.8, 0.2, 1] }
      }}
      className="pointer-events-auto w-full max-w-sm overflow-hidden rounded-2xl"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        border: '1.5px solid var(--border-strong)',
        boxShadow: 'var(--shadow-toast)'
      }}
    >
      <div className="flex items-start gap-2.5 px-3.5 py-3">
        {isRevert ? (
          <div className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle
                cx="10"
                cy="10"
                r="8"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="2"
              />
              <circle
                cx="10"
                cy="10"
                r="8"
                fill="none"
                stroke="var(--accent-coral)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 10 10)"
                style={{
                  transition: reducedMotion ? 'none' : 'stroke-dashoffset 1000ms linear'
                }}
              />
            </svg>
          </div>
        ) : (
          <span
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: badgeBg,
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)'
            }}
          >
            <IconComponent size={13} aria-hidden="true" />
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
              {toast.title}
            </p>
            {onDismiss && (
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(toast.id)}
                className="onrecord-btn onrecord-btn-ghost -mr-1 -mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <p
            className={`mt-0.5 text-xs leading-snug ${
              toast.variant === 'receipt' ? '' : 'truncate'
            }`}
            style={{ color: 'var(--text-secondary)' }}
          >
            {isRevert && !staticPreview ? revertLabel : toast.body}
          </p>

          {(toast.actionLabel || toast.secondaryActionLabel || toast.tertiaryActionLabel) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {toast.actionLabel && (
                <button
                  type="button"
                  onClick={() => onAction?.(toast, 'primary')}
                  className="onrecord-btn onrecord-btn-primary px-3 py-1 text-xs font-semibold"
                >
                  {toast.actionLabel}
                </button>
              )}
              {toast.secondaryActionLabel && (
                <button
                  type="button"
                  onClick={() => onAction?.(toast, 'secondary')}
                  className="onrecord-btn onrecord-btn-secondary px-2.5 py-1 text-xs font-medium"
                >
                  {toast.secondaryActionLabel}
                </button>
              )}
              {toast.tertiaryActionLabel && (
                <button
                  type="button"
                  onClick={() => onAction?.(toast, 'tertiary')}
                  className="onrecord-btn onrecord-btn-ghost px-2.5 py-1 text-xs font-medium"
                >
                  {toast.tertiaryActionLabel}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export interface ToastStackProps {
  toasts: ToastItem[]
  revertRemainingSec: number
  onDismiss: (id: string) => void
  onAction: (toast: ToastItem, actionKind?: 'primary' | 'secondary' | 'tertiary') => void
  inline?: boolean
}

export const ToastStack: React.FC<ToastStackProps> = ({
  toasts,
  revertRemainingSec,
  onDismiss,
  onAction,
  inline = false
}) => {
  const visible = toasts.slice(-3)

  return (
    <div
      aria-label="Notifications"
      className={
        inline
          ? 'flex flex-col gap-2 w-full max-w-sm'
          : 'pointer-events-none fixed right-4 bottom-16 z-50 flex flex-col items-end gap-2 w-full max-w-sm'
      }
    >
      <AnimatePresence initial={false}>
        {visible.map((toast) => (
          <ToastCard
            key={toast.id}
            toast={toast}
            revertRemainingSec={revertRemainingSec}
            onDismiss={onDismiss}
            onAction={onAction}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}
