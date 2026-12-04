import { useEffect } from 'react'
import { create } from 'zustand'
import { BridgeStatePayloadSchema, type BridgeStatePayload } from './schemas'
import { createMockBridge, type OnRecordBridge } from './mockBridge'

declare global {
  interface Window {
    onrecord?: OnRecordBridge
    vinxa?: OnRecordBridge
  }
}

let singletonBridge: OnRecordBridge | null = null

function resolveBridge(): { bridge: OnRecordBridge; source: 'electron' | 'mock' } {
  if (typeof window !== 'undefined') {
    const injected = window.VaartaNotes ?? window.vinxa
    if (injected) {
      return { bridge: injected, source: 'electron' }
    }
  }
  if (!singletonBridge) {
    singletonBridge = createMockBridge()
  }
  return { bridge: singletonBridge, source: 'mock' }
}

interface BridgeStore {
  state: BridgeStatePayload
  source: 'electron' | 'mock'
  setState: (next: BridgeStatePayload) => void
}

const initial = resolveBridge()
const initialParsed = BridgeStatePayloadSchema.parse(initial.bridge.getState())

const useBridgeStore = create<BridgeStore>((set) => ({
  state: initialParsed,
  source: initial.source,
  setState: (next) => set({ state: next })
}))

let subscriberRefCount = 0
let activeUnsub: (() => void) | null = null

export function useBridge(): {
  state: BridgeStatePayload
  actions: OnRecordBridge
  source: 'electron' | 'mock'
} {
  const state = useBridgeStore((s) => s.state)
  const source = useBridgeStore((s) => s.source)
  const setState = useBridgeStore((s) => s.setState)
  const { bridge } = resolveBridge()

  useEffect(() => {
    subscriberRefCount += 1
    if (subscriberRefCount === 1 && !activeUnsub) {
      activeUnsub = bridge.subscribe((raw) => {
        const parsed = BridgeStatePayloadSchema.safeParse(raw)
        if (parsed.success) {
          setState(parsed.data)
        }
      })
    }
    return () => {
      subscriberRefCount = Math.max(0, subscriberRefCount - 1)
      if (subscriberRefCount === 0 && activeUnsub) {
        activeUnsub()
        activeUnsub = null
      }
    }
  }, [bridge, setState])

  useEffect(() => {
    document.documentElement.dataset.highContrast = state.settings.overlay.highContrast
      ? 'true'
      : 'false'
  }, [state.settings.overlay.highContrast])

  return { state, actions: bridge, source }
}
