import React, { useEffect, useRef, useState } from 'react'
import mermaid from 'mermaid'

export const MERMAID_FLOW_SOURCE = `flowchart TD
 A[Install and launch] --> B[Onboarding 1: Welcome]
 B -->|Get started| C[Onboarding 2: Audio check]
 B -->|Skip setup| T
 C -->|Both meters green or Continue anyway| D[Onboarding 3: Privacy, model, hotkeys]
 C -->|Skip| T
 D -->|Done| T[Tray idle plus Try it hint]
 T -->|Ctrl+Alt+R| R[Recording: overlay, REC header, consent banner for 30 s]
 R -->|Ctrl+Alt+P| P[Paused: amber header]
 P -->|Ctrl+Alt+P| R
 R -->|Close overlay| M[Minimal REC pill]
 M -->|Click pill| R
 R -->|Ctrl+Alt+R twice within 3 s| S[Stop and save]
 R -->|Ctrl+Alt+S| S
 P -->|Ctrl+Alt+S| S
 S --> V[Toast: Recording stopped, Open]
 V -->|Open| L[Library]
 T -->|Ctrl+Alt+L or tray Open library| L
 L --> X[Session detail]
 X -->|Export| E[Export dialog] --> X
 X -->|Delete| DM[Delete modal] -->|Permanently Delete| RC[Deletion receipt toast] --> L
 T -->|Tray Settings| ST[Settings]
 ST -->|Run setup check| B
 R -->|Quit VaartaNotes| Q[Quit confirm dialog]
 R -->|Error| ER[Warning in overlay footer or toast]`

export const MermaidFlowDiagram: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [svgHtml, setSvgHtml] = useState<string>('')
  const [showSource, setShowSource] = useState(false)

  useEffect(() => {
    let cancelled = false
    const styles = getComputedStyle(document.documentElement)
    const bgDark = styles.getPropertyValue('--bg-dark-charcoal').trim()
    const bgForest = styles.getPropertyValue('--bg-dark-forest').trim()
    const textOnDark = styles.getPropertyValue('--text-on-dark').trim()
    const textMuted = styles.getPropertyValue('--text-on-dark-muted').trim()
    const accentMint = styles.getPropertyValue('--accent-mint').trim()
    const accentCoral = styles.getPropertyValue('--accent-coral').trim()

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeVariables: {
        darkMode: true,
        background: bgDark,
        primaryColor: bgForest,
        primaryTextColor: textOnDark,
        primaryBorderColor: accentMint,
        lineColor: accentCoral,
        secondaryColor: bgDark,
        tertiaryColor: bgForest,
        edgeLabelBackground: bgDark,
        textColor: textMuted,
        fontFamily: styles.getPropertyValue('--font-sans').trim()
      }
    })

    const renderId = `onrecord-flow-${Date.now()}`
    mermaid
      .render(renderId, MERMAID_FLOW_SOURCE)
      .then(({ svg }) => {
        if (!cancelled) setSvgHtml(svg)
      })
      .catch(() => {
        if (!cancelled) setSvgHtml('')
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="eyebrow-kicker">State transitions</span>
          <h2
            className="font-serif-editorial mt-0.5 text-3xl font-normal"
            style={{ color: 'var(--text-primary)' }}
          >
            Screen &amp; state flow diagram
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Rendered directly from the Part 2 Mermaid flowchart specification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSource(!showSource)}
          className="onrecord-btn onrecord-btn-secondary px-3.5 py-2 text-xs font-medium"
        >
          {showSource ? 'Hide Mermaid source' : 'View Mermaid source'}
        </button>
      </div>

      {showSource && (
        <pre
          className="overflow-x-auto rounded-2xl p-4 font-mono-tabular text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-app)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-secondary)'
          }}
        >
          {MERMAID_FLOW_SOURCE}
        </pre>
      )}

      <div
        ref={containerRef}
        className="onrecord-bento-dark overflow-x-auto p-6"
      >
        {svgHtml ? (
          <div
            className="min-w-[640px] flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
            dangerouslySetInnerHTML={{ __html: svgHtml }}
          />
        ) : (
          <p className="py-8 text-center text-xs" style={{ color: 'var(--text-on-dark-muted)' }}>
            Rendering flow diagram…
          </p>
        )}
      </div>
    </div>
  )
}
