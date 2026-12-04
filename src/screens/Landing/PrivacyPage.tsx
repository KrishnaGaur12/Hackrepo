import React from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, CheckCircle2, Eye, HardDrive, Trash2 } from 'lucide-react'
import { BRAND, PRIVACY_CARDS } from '@/bridge/sampleData'
import { LandingFooter, LandingNav } from './LandingNavFooter'

export const PrivacyPage: React.FC = () => {
  const icons = [Eye, HardDrive, Trash2, AlertTriangle]

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-canvas-outer)' }}>
      <LandingNav />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <div
          className="rounded-3xl p-6 sm:p-10 space-y-8"
          style={{
            backgroundColor: 'var(--bg-app)',
            border: '1.5px solid var(--border-strong)'
          }}
        >
          <div>
            <Link
              to="/"
              className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium no-underline"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              <span>Back to home</span>
            </Link>
            <span className="eyebrow-kicker mt-5 block">Trust &amp; guarantees</span>
            <h1
              className="font-serif-editorial mt-1 text-4xl font-normal"
              style={{ color: 'var(--text-primary)' }}
            >
              Privacy &amp; consent
            </h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {BRAND.subTagline} Here is exactly how VaartaNotes handles audio, transcripts, network blocking, and deletion.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PRIVACY_CARDS.map((card, idx) => {
              const Icon = icons[idx] ?? CheckCircle2
              return (
                <div key={card.id} className="onrecord-bento-sage p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Icon
                      size={16}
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
                    <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {card.title}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {card.body}
                  </p>
                </div>
              )
            })}
          </div>

          <section className="onrecord-bento-forest p-6 space-y-3">
            <h2
              className="font-serif-editorial text-2xl font-normal"
              style={{ color: 'var(--text-on-dark)' }}
            >
              How deletion works
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-on-dark-muted)' }}>
              When you delete a session in the Library, VaartaNotes removes three items stored in{' '}
              <code className="font-mono-tabular text-xs" style={{ color: 'var(--accent-mint)' }}>
                {BRAND.dataFolder}
              </code>
              :
            </p>
            <ul className="space-y-2 text-sm" style={{ color: 'var(--text-on-dark)' }}>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
                <span>The local audio file for that call</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
                <span>The transcript text and speaker timestamps</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
                <span>Every matching entry in the local search index</span>
              </li>
            </ul>
            <p className="text-xs pt-2" style={{ color: 'var(--text-on-dark-muted)' }}>
              After deletion finishes, a non-modal receipt confirms the exact items and timestamp removed.
            </p>
          </section>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}
