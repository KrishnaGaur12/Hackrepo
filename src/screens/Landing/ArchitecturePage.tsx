import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Cpu, Database, Lock, Mic, ShieldCheck, type LucideIcon } from 'lucide-react'
import { BRAND } from '@/bridge/sampleData'
import { LandingFooter, LandingNav } from './LandingNavFooter'

export const ArchitecturePage: React.FC = () => (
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
          <span className="eyebrow-kicker mt-5 block">Local pipeline</span>
          <h1
            className="font-serif-editorial mt-1 text-4xl font-normal"
            style={{ color: 'var(--text-primary)' }}
          >
            How it works under the hood
          </h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Audio capture, transcription and search all run locally on this laptop.
          </p>
        </div>

        <section className="onrecord-bento-sage p-6 space-y-5">
          <h2
            className="font-serif-editorial text-2xl font-normal"
            style={{ color: 'var(--text-primary)' }}
          >
            Data flow
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-4">
            <FlowBox
              icon={Mic}
              title="1. Audio capture"
              detail="Reads your microphone and your meeting audio on Windows as separate channels so You and Remote stay labeled."
            />
            <ArrowRight
              size={18}
              className="hidden md:block mx-auto"
              style={{ color: 'var(--accent-coral)' }}
              aria-hidden="true"
            />
            <FlowBox
              icon={Cpu}
              title="2. Local transcription"
              detail="Streams audio chunks into a local Whisper model chosen by your 10-second laptop speed check. Shows live text in the overlay."
            />
            <ArrowRight
              size={18}
              className="hidden md:block mx-auto"
              style={{ color: 'var(--accent-coral)' }}
              aria-hidden="true"
            />
            <FlowBox
              icon={Database}
              title="3. Local library"
              detail={`Saves audio, transcripts and search entries in ${BRAND.dataFolder} for instant phrase and prefix search.`}
            />
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="onrecord-bento-forest p-6 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} style={{ color: 'var(--accent-mint)' }} aria-hidden="true" />
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-on-dark)' }}>
                Offline mode enforcement
              </h2>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-on-dark-muted)' }}>
              When Offline mode is enabled, outbound network requests from the desktop app are intercepted and blocked before leaving Windows, updating the live counter and keeping bytes sent at 0.
            </p>
          </div>

          <div className="onrecord-card-tactile p-6 space-y-2">
            <div className="flex items-center gap-2">
              <Lock size={16} style={{ color: 'var(--accent-coral)' }} aria-hidden="true" />
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Overlay window design
              </h2>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              The overlay stays visible over Zoom, Teams or Meet without stealing keyboard focus, hides from screen capture when Privacy mode is active and shrinks to a single pill when closed during a call.
            </p>
          </div>
        </section>
      </div>
    </main>

    <LandingFooter />
  </div>
)

const FlowBox: React.FC<{
  icon: LucideIcon
  title: string
  detail: string
}> = ({ icon: Icon, title, detail }) => (
  <div className="onrecord-card-tactile p-4 space-y-2 h-full">
    <div className="flex items-center gap-2">
      <Icon size={15} style={{ color: 'var(--bg-dark-forest)' }} />
      <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
    </div>
    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
      {detail}
    </p>
  </div>
)
