import React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, Folder, X } from 'lucide-react'

export interface ExportDialogProps {
  open: boolean
  exportPath: string
  onChooseAnotherFolder: () => void
  onExportAnyway: () => void
  onClose: () => void
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  open,
  exportPath,
  onChooseAnotherFolder,
  onExportAnyway,
  onClose
}) => {
  const reducedMotion = useReducedMotion()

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
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.16, ease: [0.2, 0.8, 0.2, 1] }}
              className="w-full max-w-md rounded-3xl p-6"
              style={{
                backgroundColor: 'var(--bg-app)',
                border: '1.5px solid var(--border-strong)',
                boxShadow: 'var(--shadow-toast)'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <Dialog.Title
                  className="font-serif-editorial text-2xl font-normal"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Export to this folder?
                </Dialog.Title>
                <button
                  type="button"
                  aria-label="Cancel export"
                  onClick={onClose}
                  className="onrecord-btn onrecord-btn-secondary flex h-8 w-8 items-center justify-center"
                >
                  <X size={14} />
                </button>
              </div>

              <div
                className="mt-4 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 font-mono-tabular text-xs break-all"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                <Folder size={14} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                <span>{exportPath}</span>
              </div>

              <div
                className="mt-3 flex items-start gap-2 rounded-2xl p-3.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--accent-amber-bg)',
                  border: '1px solid var(--accent-amber-border)',
                  color: 'var(--text-primary)'
                }}
              >
                <AlertTriangle
                  size={15}
                  className="mt-0.5 shrink-0"
                  style={{ color: 'var(--state-paused)' }}
                  aria-hidden="true"
                />
                <span>
                  This folder looks cloud-synced. Your transcript will be copied to OneDrive.
                </span>
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={onChooseAnotherFolder}
                  className="onrecord-btn onrecord-btn-primary px-4 py-2 text-xs font-semibold"
                >
                  Choose another folder
                </button>
                <button
                  type="button"
                  onClick={onExportAnyway}
                  className="onrecord-btn onrecord-btn-secondary px-4 py-2 text-xs font-medium"
                >
                  Export anyway
                </button>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
