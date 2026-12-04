import React from 'react'

interface LogoProps {
  size?: number
  showRecordingDot?: boolean
  status?: 'idle' | 'recording' | 'paused' | 'stopped'
  inverted?: boolean
  className?: string
}

export const OnRecordLogo: React.FC<LogoProps> = ({
  size = 26,
  showRecordingDot = false,
  status = 'idle',
  inverted = false,
  className = ''
}) => {
  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="8"
          style={{
            fill: inverted ? 'var(--text-on-dark)' : 'var(--bg-dark-forest)',
            stroke: inverted ? 'var(--text-on-dark)' : 'var(--border-strong)'
          }}
          strokeWidth="1.5"
        />
        <path
          d="M8.5 11V17M12 8.5V19.5M16 10.5V17.5M19.5 12.5V15.5"
          style={{
            stroke: inverted ? 'var(--bg-dark-charcoal)' : 'var(--accent-mint)'
          }}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {showRecordingDot && (status === 'recording' || status === 'paused') && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border"
          style={{
            backgroundColor: status === 'recording' ? 'var(--accent-coral)' : 'var(--accent-amber)',
            borderColor: inverted ? 'var(--bg-dark-charcoal)' : 'var(--bg-app)'
          }}
        />
      )}
    </span>
  )
}
