import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Layers, Play, X } from 'lucide-react'
import { BRAND } from '@/bridge/sampleData'
import { DownloadMenuButton, type DownloadPlatform } from '@/components/ui/DownloadMenuButton'
import { OnRecordLogo } from '@/components/ui/Logo'

export const LandingNav: React.FC<{ onDownloadClick?: (platform?: DownloadPlatform) => void }> = ({
  onDownloadClick
}) => {
  const [navNotice, setNavNotice] = useState<string | null>(null)

  const handlePlatform = (platform: DownloadPlatform) => {
    onDownloadClick?.(platform)
    if (onDownloadClick) return
    setNavNotice(
      platform === 'windows'
        ? 'Downloading vaartanotes-desktop.exe (Windows 10/11).'
        : `${platform === 'mac' ? 'Mac' : 'Linux'} build is coming soon. Try the live app or Windows .exe.`
    )
  }

  return (
    <header className="sticky top-0 z-40 px-4 pt-4 pb-2" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
    <div
      className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-3xl sm:rounded-full px-3 sm:px-4 py-1.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-strong)'
      }}
    >
      <Link to="/" className="flex items-center gap-2.5 no-underline shrink-0">
        <OnRecordLogo size={24} />
        <span className="text-sm font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          {BRAND.name}
        </span>
      </Link>

      <div className="hidden lg:block h-px flex-1 max-w-14" style={{ backgroundColor: 'var(--border-strong)' }} />

      <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-5 text-xs font-medium">
        <a
          href="/#how"
          className="no-underline transition-colors hover:text-[var(--text-primary)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          How it works
        </a>
        <Link
          to="/privacy"
          className="no-underline transition-colors hover:text-[var(--text-primary)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          Privacy
        </Link>
        <Link
          to="/gallery"
          className="no-underline transition-colors hover:text-[var(--text-primary)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          UI Gallery
        </Link>
        <Link
          to="/app"
          className="no-underline transition-colors hover:text-[var(--text-primary)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          Live app
        </Link>
        <a
          href={BRAND.githubUrl}
          target="_blank"
          rel="noreferrer"
          className="no-underline transition-colors hover:text-[var(--text-primary)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          GitHub
        </a>
      </nav>

      <div className="hidden lg:block h-px flex-1 max-w-14" style={{ backgroundColor: 'var(--border-strong)' }} />

      <div className="flex items-center gap-2.5 shrink-0">
        <Link
          to="/gallery"
          className="onrecord-btn onrecord-btn-secondary inline-flex md:hidden items-center gap-1.5 px-3 py-1.5 text-xs font-medium no-underline"
        >
          <Layers size={13} aria-hidden="true" />
          <span>Gallery</span>
        </Link>
        <Link
          to="/app"
          className="hidden sm:inline-block text-xs font-medium no-underline px-2 py-1"
          style={{ color: 'var(--text-primary)' }}
        >
          Open app
        </Link>
        <DownloadMenuButton
          variant="primary"
          size="sm"
          align="right"
          onSelectPlatform={handlePlatform}
        />
      </div>
    </div>
    {navNotice && (
      <div
        role="status"
        className="mx-auto mt-2 flex max-w-6xl items-center justify-between gap-2 rounded-full px-4 py-1.5 text-xs"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          color: 'var(--text-primary)'
        }}
      >
        <span>{navNotice}</span>
        <button
          type="button"
          onClick={() => setNavNotice(null)}
          aria-label="Dismiss download message"
          className="p-0.5"
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    )}
  </header>
  )
}

export const LandingFooter: React.FC = () => (
  <footer className="px-4 pb-8 pt-6" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
    <div
      className="mx-auto flex max-w-6xl flex-col sm:flex-row items-start sm:items-center justify-between gap-6 rounded-3xl px-6 py-6"
      style={{
        backgroundColor: 'var(--bg-dark-charcoal)',
        border: '1px solid var(--border-strong)',
        color: 'var(--text-on-dark)'
      }}
    >
      <div className="flex items-center gap-3">
        <OnRecordLogo size={24} inverted />
        <div>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-on-dark)' }}>
            {BRAND.hackathonFooter}
          </p>
          <p className="text-xs" style={{ color: 'var(--text-on-dark-muted)' }}>
            {BRAND.tagline}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
        <Link to="/privacy" className="no-underline" style={{ color: 'var(--text-on-dark-muted)' }}>
          Privacy &amp; consent
        </Link>
        <Link to="/architecture" className="no-underline" style={{ color: 'var(--text-on-dark-muted)' }}>
          How it works under the hood
        </Link>
        <Link to="/gallery" className="no-underline" style={{ color: 'var(--text-on-dark-muted)' }}>
          UI Gallery
        </Link>
        <a
          href={BRAND.githubUrl}
          target="_blank"
          rel="noreferrer"
          className="no-underline"
          style={{ color: 'var(--text-on-dark-muted)' }}
        >
          GitHub
        </a>
        <a
          href="/#demo"
          className="inline-flex items-center gap-1 no-underline"
          style={{ color: 'var(--accent-mint)' }}
        >
          <Play size={11} aria-hidden="true" />
          <span>Demo video</span>
        </a>
      </div>
    </div>
  </footer>
)
