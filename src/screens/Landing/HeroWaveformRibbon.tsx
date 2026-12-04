import React, { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const EASE_CALM = [0.2, 0.8, 0.2, 1] as const

// Signature double-peak symmetric envelope echoing live speech cadence
const WAVEFORM_BARS = [18, 28, 44, 68, 92, 74, 50, 32, 42, 66, 94, 72, 46, 30, 18] as const

interface RibbonVariant {
  id: 'lg' | 'md' | 'sm'
  wrapperClass: string
  viewBox: string
  centerTopPercent: string
  pillClass: string
  barMaxPx: number
  barWidthPx: number
  barGapClass: string
  leftPath: string
  rightPath: string
  ribbonStrokeWidth: number
  leftFontSize: number
  rightFontSize: number
  leftSpeedPxPerSec: number
  rightSpeedPxPerSec: number
  leftCopy: string
  rightCopy: string
  leftStaticOffset: number
  rightStaticOffset: number
}

const RIBBON_VARIANTS: readonly RibbonVariant[] = [
  {
    id: 'lg',
    wrapperClass: 'hidden lg:block aspect-[1200/162]',
    viewBox: '0 0 1200 162',
    centerTopPercent: '70.37%',
    pillClass: 'h-[50px] w-[112px]',
    barMaxPx: 28,
    barWidthPx: 2.5,
    barGapClass: 'gap-[3.5px]',
    leftPath: 'M -20 42 C 95 14, 195 138, 345 126 C 445 118, 515 114, 572 114',
    rightPath: 'M 595 114 C 745 116, 960 94, 1236 44',
    ribbonStrokeWidth: 34,
    leftFontSize: 13.5,
    rightFontSize: 13,
    leftSpeedPxPerSec: 88,
    rightSpeedPxPerSec: 88,
    leftCopy:
      "Wait—phase two stays fixed fee, right? Pull up Tuesday's notes from Meera on this call · ",
    rightCopy: 'Phase two is a fixed fee — 0 bytes sent, transcribed on this laptop · ',
    leftStaticOffset: 16,
    rightStaticOffset: 72
  },
  {
    id: 'md',
    wrapperClass: 'hidden sm:block lg:hidden aspect-[820/135]',
    viewBox: '0 0 820 135',
    centerTopPercent: '69.63%',
    pillClass: 'h-[44px] w-[98px]',
    barMaxPx: 24,
    barWidthPx: 2,
    barGapClass: 'gap-[3px]',
    leftPath: 'M -18 36 C 65 14, 145 116, 255 104 C 320 96, 365 94, 394 94',
    rightPath: 'M 405 94 C 525 96, 670 76, 848 36',
    ribbonStrokeWidth: 30,
    leftFontSize: 12,
    rightFontSize: 11.5,
    leftSpeedPxPerSec: 72,
    rightSpeedPxPerSec: 72,
    leftCopy: "Wait—phase two stays fixed fee? Pull up Tuesday's call notes · ",
    rightCopy: 'Phase two stays fixed fee · 0 bytes sent locally · ',
    leftStaticOffset: 12,
    rightStaticOffset: 64
  },
  {
    id: 'sm',
    wrapperClass: 'block sm:hidden aspect-[400/110]',
    viewBox: '0 0 400 110',
    centerTopPercent: '65.45%',
    pillClass: 'h-[38px] w-[82px]',
    barMaxPx: 20,
    barWidthPx: 2,
    barGapClass: 'gap-[2px]',
    leftPath: 'M -14 30 C 42 18, 92 82, 180 72',
    rightPath: 'M 196 72 C 268 72, 332 54, 418 28',
    ribbonStrokeWidth: 25,
    leftFontSize: 10.5,
    rightFontSize: 10,
    leftSpeedPxPerSec: 48,
    rightSpeedPxPerSec: 48,
    leftCopy: 'Phase two fixed fee · call notes · ',
    rightCopy: 'Phase two · 0 bytes sent · ',
    leftStaticOffset: 8,
    rightStaticOffset: 52
  }
] as const

const SingleRibbonBand: React.FC<{
  variant: RibbonVariant
  reducedMotion: boolean
}> = ({ variant: v, reducedMotion }) => {
  const leftPathId = `onrecord-hero-left-${v.id}`
  const rightPathId = `onrecord-hero-right-${v.id}`

  const leftMeasureRef = useRef<SVGTextElement | null>(null)
  const rightMeasureRef = useRef<SVGTextElement | null>(null)
  const leftTextPathRef = useRef<SVGTextPathElement | null>(null)
  const rightTextPathRef = useRef<SVGTextPathElement | null>(null)

  useEffect(() => {
    if (reducedMotion) {
      leftTextPathRef.current?.setAttribute('startOffset', String(v.leftStaticOffset))
      rightTextPathRef.current?.setAttribute('startOffset', String(v.rightStaticOffset))
      return
    }

    let rafId = 0
    let lastTime = 0
    let leftWidth = 480
    let rightWidth = 420
    let leftProgress = 0
    let rightProgress = 0

    const measure = () => {
      if (leftMeasureRef.current) {
        const w = leftMeasureRef.current.getComputedTextLength()
        if (w > 20) leftWidth = w
      }
      if (rightMeasureRef.current) {
        const w = rightMeasureRef.current.getComputedTextLength()
        if (w > 20) rightWidth = w
      }
    }

    measure()
    void document.fonts?.ready.then(measure)

    const tick = (now: number) => {
      if (!lastTime) lastTime = now
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      leftProgress = (leftProgress + v.leftSpeedPxPerSec * dt) % leftWidth
      rightProgress = (rightProgress + v.rightSpeedPxPerSec * dt) % rightWidth

      leftTextPathRef.current?.setAttribute(
        'startOffset',
        (leftProgress - leftWidth).toFixed(2)
      )
      rightTextPathRef.current?.setAttribute(
        'startOffset',
        (rightProgress - rightWidth).toFixed(2)
      )

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [reducedMotion, v])

  const leftStream = reducedMotion ? v.leftCopy : v.leftCopy.repeat(4)
  const rightStream = reducedMotion ? v.rightCopy : v.rightCopy.repeat(4)

  return (
    <div className={`relative w-full ${v.wrapperClass}`}>
      <svg
        viewBox={v.viewBox}
        preserveAspectRatio="xMidYMid meet"
        className="block h-full w-full overflow-visible"
      >
        <defs>
          <path id={leftPathId} d={v.leftPath} />
          <path id={rightPathId} d={v.rightPath} />
        </defs>

        {/* Hidden single-copy rulers to compute exact SVG loop span for seamless wrapping */}
        <text
          ref={leftMeasureRef}
          x={0}
          y={-200}
          opacity={0}
          fontSize={v.leftFontSize}
          fontFamily="var(--font-sans)"
          fontWeight={500}
          letterSpacing="-0.01em"
        >
          {v.leftCopy}
        </text>
        <text
          ref={rightMeasureRef}
          x={0}
          y={-200}
          opacity={0}
          fontSize={v.rightFontSize}
          fontFamily="var(--font-sans)"
          fontWeight={500}
        >
          {v.rightCopy}
        </text>

        {/* Soft muted incoming raw speech path on the left */}
        <text
          fill="var(--text-muted)"
          opacity={0.78}
          fontSize={v.leftFontSize}
          fontFamily="var(--font-sans)"
          fontWeight={500}
          letterSpacing="-0.01em"
        >
          <textPath
            ref={leftTextPathRef}
            href={`#${leftPathId}`}
            startOffset={v.leftStaticOffset}
          >
            {leftStream}
          </textPath>
        </text>

        {/* Solid obsidian curved ribbon emerging from the center waveform pill */}
        <motion.path
          d={v.rightPath}
          fill="none"
          stroke="var(--bg-dark-charcoal)"
          strokeWidth={v.ribbonStrokeWidth}
          strokeLinecap="round"
          strokeDasharray="760"
          initial={reducedMotion ? false : { strokeDashoffset: 760 }}
          animate={{ strokeDashoffset: 0 }}
          transition={{ duration: 0.45, delay: 0.1, ease: EASE_CALM }}
        />

        {/* Crisp ivory local transcript text streaming along the obsidian ribbon */}
        <text
          fill="var(--text-on-dark)"
          fontSize={v.rightFontSize}
          fontFamily="var(--font-sans)"
          fontWeight={500}
          dominantBaseline="central"
        >
          <textPath
            ref={rightTextPathRef}
            href={`#${rightPathId}`}
            startOffset={v.rightStaticOffset}
          >
            {rightStream}
          </textPath>
        </text>
      </svg>

      {/* Central capsule voice waveform indicator pinned cleanly over path junction */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center rounded-full ${v.pillClass}`}
        style={{
          top: v.centerTopPercent,
          backgroundColor: 'var(--bg-app)',
          border: '1.5px solid var(--border-strong)',
          boxShadow: 'var(--shadow-tactile)'
        }}
      >
        <div className={`flex items-center justify-center ${v.barGapClass}`}>
          {WAVEFORM_BARS.map((pct, idx) => {
            const baseHeight = Math.max(4, Math.round((pct / 100) * v.barMaxPx))
            return (
              <motion.span
                key={idx}
                className="block rounded-full"
                animate={
                  reducedMotion
                    ? undefined
                    : {
                        scaleY: [0.36, 1.14, 0.48]
                      }
                }
                transition={
                  reducedMotion
                    ? undefined
                    : {
                        duration: 0.42 + (idx % 5) * 0.08,
                        repeat: Infinity,
                        repeatType: 'mirror',
                        ease: EASE_CALM,
                        delay: idx * 0.03
                      }
                }
                style={{
                  width: `${v.barWidthPx}px`,
                  height: `${baseHeight}px`,
                  backgroundColor: 'var(--text-primary)'
                }}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}

export const HeroWaveformRibbon: React.FC = () => {
  const reducedMotion = Boolean(useReducedMotion())

  return (
    <motion.div
      aria-hidden="true"
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: 0.14, ease: EASE_CALM }}
      className="relative mt-5 sm:mt-6 lg:mt-6 -mx-5 sm:-mx-8 lg:-mx-10 select-none pointer-events-none"
    >
      {RIBBON_VARIANTS.map((v) => (
        <SingleRibbonBand key={v.id} variant={v} reducedMotion={reducedMotion} />
      ))}
    </motion.div>
  )
}
