import React, { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, Eye, HardDrive, ShieldCheck, Trash2, X } from 'lucide-react'
import { PRIVACY_CARDS } from '@/bridge/sampleData'

const ModalShell: React.FC<{
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  fadeOnly?: boolean
  inline?: boolean
  maxWidthClass?: string
}> = ({
  open,
  onClose,
  title,
  children,
  fadeOnly = false,
  inline = false,
  maxWidthClass = 'max-w-md'
}) => {
  const reducedMotion = useReducedMotion()

  if (inline) {
    return (
      <div
        role="dialog"
        aria-label={title}
        className={`w-full ${maxWidthClass} rounded-3xl p-6`}
        style={{
          backgroundColor: 'var(--bg-app)',
          border: '1.5px solid var(--border-strong)',
          boxShadow: 'var(--shadow-toast)'
        }}
      >
        {children}
      </div>
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.08 : 0.12 }}
            className="fixed inset-0 z-50"
            style={{ backgroundColor: 'var(--bg-scrim)' }}
          />
        </Dialog.Overlay>
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={
                fadeOnly || reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={fadeOnly || reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{
                duration: reducedMotion ? 0.1 : fadeOnly ? 0.12 : 0.16,
                ease: [0.2, 0.8, 0.2, 1]
              }}
              className={`w-full ${maxWidthClass} rounded-3xl p-6`}
              style={{
                backgroundColor: 'var(--bg-app)',
                border: '1.5px solid var(--border-strong)',
                boxShadow: 'var(--shadow-toast)'
              }}
            >
              {children}
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export interface DeleteSessionModalProps {
  open: boolean
  sessionTitle: string
  sessionDuration: string
  onCancel: () => void
  onConfirm: () => void
  inline?: boolean
}

export const DeleteSessionModal: React.FC<DeleteSessionModalProps> = ({
  open,
  sessionTitle,
  sessionDuration,
  onCancel,
  onConfirm,
  inline = false
}) => (
  <ModalShell open={open} onClose={onCancel} title="Delete this session?" inline={inline}>
    <h2
      className="font-serif-editorial text-2xl font-normal"
      style={{ color: 'var(--text-primary)' }}
    >
      Delete this session?
    </h2>
    <p className="mt-2 mono-tag" style={{ color: 'var(--state-rec-text)' }}>
      {sessionTitle} · {sessionDuration}
    </p>
    <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
      This permanently deletes the audio and transcript. This can&apos;t be undone.
    </p>
    <div className="mt-5 flex justify-end gap-2">
      <button
        type="button"
        onClick={onCancel}
        className="onrecord-btn onrecord-btn-secondary px-4 py-2 text-xs font-medium"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        className="onrecord-btn onrecord-btn-danger-solid px-4 py-2 text-xs font-semibold"
      >
        Permanently delete
      </button>
    </div>
  </ModalShell>
)

export interface DeleteAllModalProps {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
  inline?: boolean
  initialConfirmText?: string
}

export const DeleteAllModal: React.FC<DeleteAllModalProps> = ({
  open,
  onCancel,
  onConfirm,
  inline = false,
  initialConfirmText = ''
}) => {
  const reducedMotion = useReducedMotion()
  const [confirmText, setConfirmText] = useState(initialConfirmText)
  const unlocked = confirmText === 'DELETE'

  return (
    <ModalShell open={open} onClose={onCancel} title="Delete all data?" inline={inline}>
      <h2
        className="font-serif-editorial text-2xl font-normal"
        style={{ color: 'var(--text-primary)' }}
      >
        Delete all data?
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        Every session, recording and setting will be removed.
      </p>

      <div className="mt-4 space-y-1.5">
        <label
          htmlFor={inline ? undefined : 'delete-all-confirm-input'}
          className="eyebrow-kicker block"
        >
          Type DELETE to confirm
        </label>
        <input
          id={inline ? undefined : 'delete-all-confirm-input'}
          type="text"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder="DELETE"
          className="w-full px-3.5 py-2 font-mono-tabular text-xs outline-none onrecord-pill"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1.5px solid var(--border-strong)',
            color: 'var(--text-primary)'
          }}
        />
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="onrecord-btn onrecord-btn-secondary px-4 py-2 text-xs font-medium"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!unlocked}
          onClick={() => {
            if (!unlocked) return
            setConfirmText('')
            onConfirm()
          }}
          className="onrecord-btn px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          style={{
            backgroundColor: unlocked ? 'var(--accent-coral)' : 'var(--bg-surface)',
            border: '1.5px solid var(--border-strong)',
            color: 'var(--text-primary)',
            transition: reducedMotion ? 'none' : 'background-color 150ms var(--ease-standard)'
          }}
        >
          Delete everything
        </button>
      </div>
    </ModalShell>
  )
}

export interface QuitRecordingModalProps {
  open: boolean
  onKeepRecording: () => void
  onStopAndQuit: () => void
  inline?: boolean
}

export const QuitRecordingModal: React.FC<QuitRecordingModalProps> = ({
  open,
  onKeepRecording,
  onStopAndQuit,
  inline = false
}) => (
  <ModalShell
    open={open}
    onClose={onKeepRecording}
    title="Recording is in progress"
    fadeOnly
    inline={inline}
  >
    <h2
      className="font-serif-editorial text-2xl font-normal"
      style={{ color: 'var(--text-primary)' }}
    >
      Recording is in progress
    </h2>
    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
      Stop and save, or keep recording in the background?
    </p>
    <div className="mt-5 flex justify-end gap-2">
      <button
        type="button"
        onClick={onKeepRecording}
        className="onrecord-btn onrecord-btn-primary px-4 py-2 text-xs font-semibold"
      >
        Keep recording
      </button>
      <button
        type="button"
        onClick={onStopAndQuit}
        className="onrecord-btn onrecord-btn-danger-solid px-4 py-2 text-xs font-semibold"
      >
        Stop and quit
      </button>
    </div>
  </ModalShell>
)

export interface PrivacyConsentModalProps {
  open: boolean
  onClose: () => void
  inline?: boolean
}

export const PrivacyConsentModal: React.FC<PrivacyConsentModalProps> = ({
  open,
  onClose,
  inline = false
}) => {
  const icons = [Eye, HardDrive, Trash2, AlertTriangle]

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Privacy & consent"
      inline={inline}
      maxWidthClass="max-w-2xl"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} style={{ color: 'var(--bg-dark-forest)' }} aria-hidden="true" />
          <h2
            className="font-serif-editorial text-2xl font-normal"
            style={{ color: 'var(--text-primary)' }}
          >
            Privacy &amp; consent
          </h2>
        </div>
        {!inline && (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="onrecord-btn onrecord-btn-secondary flex h-8 w-8 items-center justify-center"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PRIVACY_CARDS.map((card, idx) => {
          const Icon = icons[idx] ?? ShieldCheck
          return (
            <div
              key={card.id}
              className="onrecord-bento-sage p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <Icon
                  size={14}
                  style={{
                    color:
                      card.id === 'honest-limits'
                        ? 'var(--state-paused)'
                        : card.id === 'always-know'
                          ? 'var(--state-rec-text)'
                          : 'var(--bg-dark-forest)'
                  }}
                  aria-hidden="true"
                />
                <h3 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {card.title}
                </h3>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {card.body}
              </p>
            </div>
          )
        })}
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="onrecord-btn onrecord-btn-primary px-5 py-2 text-xs font-semibold"
        >
          Close
        </button>
      </div>
    </ModalShell>
  )
}
