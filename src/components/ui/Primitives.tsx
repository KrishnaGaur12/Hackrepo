import React from 'react'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import * as SliderPrimitive from '@radix-ui/react-slider'
import { motion, useReducedMotion } from 'framer-motion'

export const AppTooltipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <TooltipPrimitive.Provider delayDuration={280}>{children}</TooltipPrimitive.Provider>
)

interface TooltipProps {
  label: string
  children: React.ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
}

export const Tooltip: React.FC<TooltipProps> = ({ label, children, side = 'top' }) => (
  <TooltipPrimitive.Root>
    <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        side={side}
        sideOffset={6}
        className="z-50 select-none px-2.5 py-1.5 text-xs font-medium leading-tight"
        style={{
          backgroundColor: 'var(--bg-dark-charcoal)',
          color: 'var(--text-on-dark)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-pill)',
          boxShadow: 'var(--shadow-tactile)'
        }}
      >
        {label}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  </TooltipPrimitive.Root>
)

interface SwitchProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  id?: string
  ariaLabel?: string
  disabled?: boolean
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onCheckedChange,
  id,
  ariaLabel,
  disabled
}) => {
  const reducedMotion = useReducedMotion()
  return (
    <SwitchPrimitive.Root
      id={id}
      aria-label={ariaLabel}
      disabled={disabled}
      checked={checked}
      onCheckedChange={onCheckedChange}
      className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        backgroundColor: checked ? 'var(--bg-dark-forest)' : 'var(--bg-surface)',
        borderColor: 'var(--border-strong)',
        borderWidth: '1.5px',
        transitionDuration: reducedMotion ? '1ms' : '140ms'
      }}
    >
      <SwitchPrimitive.Thumb asChild>
        <motion.span
          layout
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.14, ease: [0.2, 0.8, 0.2, 1] }
          }
          className="block h-4 w-4 rounded-full"
          style={{
            backgroundColor: checked ? 'var(--accent-mint)' : 'var(--text-primary)',
            transform: checked ? 'translateX(20px)' : 'translateX(0px)'
          }}
        />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
}

interface SliderProps {
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  ariaLabel: string
  className?: string
}

export const Slider: React.FC<SliderProps> = ({
  value,
  min,
  max,
  step = 1,
  onChange,
  ariaLabel,
  className = ''
}) => (
  <SliderPrimitive.Root
    value={[value]}
    min={min}
    max={max}
    step={step}
    onValueChange={(vals) => {
      const next = vals[0]
      if (typeof next === 'number') onChange(next)
    }}
    aria-label={ariaLabel}
    className={`relative flex h-5 touch-none select-none items-center ${className}`}
  >
    <SliderPrimitive.Track
      className="relative h-1.5 w-full grow overflow-hidden rounded-full"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)'
      }}
    >
      <SliderPrimitive.Range
        className="absolute h-full rounded-full"
        style={{ backgroundColor: 'var(--accent-coral)' }}
      />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      className="block h-4 w-4 rounded-full cursor-pointer"
      style={{
        backgroundColor: 'var(--cta-lavender)',
        border: '1.5px solid var(--border-strong)'
      }}
    />
  </SliderPrimitive.Root>
)

export const Keycap: React.FC<{
  combo: string
  active?: boolean
  className?: string
}> = ({ combo, active = false, className = '' }) => (
  <kbd
    className={`onrecord-keycap ${active ? 'onrecord-keycap-active' : ''} ${className}`}
  >
    {combo}
  </kbd>
)

interface MeterBarProps {
  label: string
  level: number
  paused?: boolean
  colorToken: 'blue' | 'teal'
  compact?: boolean
}

export const MeterBar: React.FC<MeterBarProps> = ({
  label,
  level,
  paused = false,
  colorToken,
  compact = false
}) => {
  const reducedMotion = useReducedMotion()
  const fillColor = colorToken === 'blue' ? 'var(--bg-dark-forest)' : 'var(--accent-coral)'
  const pct = paused ? 3 : Math.max(4, Math.min(100, Math.round(level * 100)))

  return (
    <div className="flex items-center gap-2 min-w-0">
      <span
        className="text-xs font-medium shrink-0"
        style={{ color: 'var(--text-secondary)' }}
      >
        {label}
      </span>
      <div
        className={`relative flex-1 overflow-hidden rounded-full ${compact ? 'h-1.5' : 'h-2'}`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)'
        }}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={paused ? 0 : pct}
      >
        <div
          className="h-full rounded-full origin-left"
          style={{
            width: paused ? '2px' : `${pct}%`,
            backgroundColor: paused ? 'var(--accent-amber)' : fillColor,
            transition: reducedMotion
              ? 'none'
              : paused
                ? 'width 200ms var(--ease-standard)'
                : 'width 40ms linear'
          }}
        />
      </div>
    </div>
  )
}
