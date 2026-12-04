import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useVirtualizer } from '@tanstack/react-virtual'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import WaveSurfer from 'wavesurfer.js'
import {
  Bookmark,
  ChevronDown,
  Copy,
  Download,
  Pause,
  Pencil,
  Play,
  Search,
  Trash2,
  X
} from 'lucide-react'
import type { ExportResult, Session, TranscriptEntry } from '@/bridge/schemas'
import { buildSessionWaveformBlobUrl } from '@/bridge/audioEngine'
import { formatShortDuration } from '@/bridge/mockBridge'
import { Keycap } from '@/components/ui/Primitives'
import { SpeakerChip } from '@/screens/Overlay'
import { ExportDialog } from './ExportDialog'

type SpeakerFilter = 'all' | 'You' | 'Remote'
type DateFilter = 'all' | 'today' | 'last7'
type ChannelMode = 'all' | 'you' | 'remote'

export interface LibraryProps {
  sessions: Session[]
  selectedSessionId: string | null
  onSelectSession: (id: string) => void
  onRenameSession: (id: string, title: string) => void
  onCopyTranscript: (id: string) => void
  onExportSession: (
    id: string,
    format: 'md' | 'txt' | 'srt',
    options?: { forceAnyway?: boolean; folderPath?: string }
  ) => Promise<ExportResult>
  onRequestDeleteSession: (id: string) => void
  initialSearchQuery?: string
  initialEmptySearchPreview?: boolean
  initialChannelMode?: ChannelMode
  disableWaveformAutoLoad?: boolean
  className?: string
}

interface SearchMatch {
  entry: TranscriptEntry
  terms: string[]
}

function parseQueryTerms(raw: string): Array<{ type: 'phrase' | 'prefix' | 'word'; value: string }> {
  const tokens: Array<{ type: 'phrase' | 'prefix' | 'word'; value: string }> = []
  const regex = /"([^"]+)"|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(raw.trim())) !== null) {
    if (match[1]) {
      tokens.push({ type: 'phrase', value: match[1].toLowerCase() })
    } else if (match[2]) {
      const w = match[2].toLowerCase()
      if (w.endsWith('*') && w.length > 1) {
        tokens.push({ type: 'prefix', value: w.slice(0, -1) })
      } else {
        tokens.push({ type: 'word', value: w })
      }
    }
  }
  return tokens
}

function entryMatchesQuery(
  entry: TranscriptEntry,
  tokens: Array<{ type: 'phrase' | 'prefix' | 'word'; value: string }>
): boolean {
  if (tokens.length === 0) return true
  const hay = (
    entry.kind === 'overlap' && entry.overlapPair
      ? `${entry.overlapPair.remoteText} ${entry.overlapPair.youText}`
      : entry.text
  ).toLowerCase()

  return tokens.every((tok) => {
    if (tok.type === 'phrase') return hay.includes(tok.value)
    if (tok.type === 'prefix') {
      return hay.split(/\s+/).some((word) => word.replace(/^[^a-z0-9]+/i, '').startsWith(tok.value))
    }
    return hay.includes(tok.value)
  })
}

function highlightText(text: string, rawQuery: string): React.ReactNode {
  const tokens = parseQueryTerms(rawQuery)
  if (tokens.length === 0) return text

  const escaped = tokens
    .map((t) => t.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean)
  if (escaped.length === 0) return text

  const regex = new RegExp(`(${escaped.join('|')}[a-z0-9]*)`, 'gi')
  const parts = text.split(regex)
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="onrecord-mark">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  )
}

export const Library: React.FC<LibraryProps> = ({
  sessions,
  selectedSessionId,
  onSelectSession,
  onRenameSession,
  onCopyTranscript,
  onExportSession,
  onRequestDeleteSession,
  initialSearchQuery = '',
  initialChannelMode = 'all',
  disableWaveformAutoLoad = false,
  className = ''
}) => {
  const reducedMotion = useReducedMotion()
  const [searchInput, setSearchInput] = useState(initialSearchQuery)
  const [debouncedQuery, setDebouncedQuery] = useState(initialSearchQuery)
  const [speakerFilter, setSpeakerFilter] = useState<SpeakerFilter>('all')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [bookmarksOnly, setBookmarksOnly] = useState(false)

  const [editingTitle, setEditingTitle] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [channelMode, setChannelMode] = useState<ChannelMode>(initialChannelMode)

  const [pendingExport, setPendingExport] = useState<{
    sessionId: string
    format: 'md' | 'txt' | 'srt'
    path: string
  } | null>(null)

  const waveformContainerRef = useRef<HTMLDivElement | null>(null)
  const waveSurferRef = useRef<WaveSurfer | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playSeconds, setPlaySeconds] = useState(0)
  const [audioDuration, setAudioDuration] = useState(90)
  const [hoverTime, setHoverTime] = useState<{ x: number; label: string } | null>(null)

  const listParentRef = useRef<HTMLDivElement | null>(null)
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null)
  const entryRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    setSearchInput(initialSearchQuery)
    setDebouncedQuery(initialSearchQuery)
  }, [initialSearchQuery])

  // 150ms search debounce
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchInput), 150)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const queryTokens = useMemo(() => parseQueryTerms(debouncedQuery), [debouncedQuery])

  const filteredSessions = useMemo(() => {
    return sessions
      .map((session) => {
        if (bookmarksOnly && !session.hasBookmarks) return null
        if (dateFilter === 'today' && !session.dateLabel.startsWith('Dec 4')) return null
        if (
          dateFilter === 'last7' &&
          !['Dec 4', 'Dec 3', 'Dec 1'].some((d) => session.dateLabel.startsWith(d))
        ) {
          return null
        }

        const speakerEntries = session.entries.filter((e) => {
          if (speakerFilter === 'all') return true
          if (e.kind === 'overlap') return true
          return e.speaker === speakerFilter
        })

        const matches: SearchMatch[] =
          queryTokens.length === 0
            ? []
            : speakerEntries
                .filter((e) => entryMatchesQuery(e, queryTokens))
                .map((e) => ({ entry: e, terms: queryTokens.map((t) => t.value) }))

        if (queryTokens.length > 0 && matches.length === 0) {
          const titleMatch = queryTokens.every((t) => session.title.toLowerCase().includes(t.value))
          if (!titleMatch) return null
        }

        return { session, matches }
      })
      .filter((x): x is { session: Session; matches: SearchMatch[] } => x !== null)
  }, [sessions, bookmarksOnly, dateFilter, speakerFilter, queryTokens])

  const activeSession =
    filteredSessions.find((s) => s.session.id === selectedSessionId)?.session ??
    sessions.find((s) => s.id === selectedSessionId) ??
    filteredSessions[0]?.session ??
    null

  const rowVirtualizer = useVirtualizer({
    count: filteredSessions.length,
    getScrollElement: () => listParentRef.current,
    estimateSize: () => 104,
    overscan: 4
  })

  // Build wavesurfer instance when activeSession changes
  useEffect(() => {
    if (disableWaveformAutoLoad || !activeSession || !waveformContainerRef.current) return

    const styles = getComputedStyle(document.documentElement)
    const waveColor = styles.getPropertyValue('--border-subtle').trim()
    const progressColor =
      channelMode === 'remote'
        ? styles.getPropertyValue('--accent-coral').trim()
        : styles.getPropertyValue('--bg-dark-forest').trim()

    const blobUrl = buildSessionWaveformBlobUrl(activeSession.entries, 90)
    const ws = WaveSurfer.create({
      container: waveformContainerRef.current,
      waveColor,
      progressColor,
      cursorColor: styles.getPropertyValue('--border-strong').trim(),
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      height: 52,
      normalize: true,
      url: blobUrl
    })

    waveSurferRef.current = ws
    setIsPlaying(false)
    setPlaySeconds(0)

    ws.on('ready', (dur) => setAudioDuration(dur || 90))
    ws.on('timeupdate', (current) => setPlaySeconds(current))
    ws.on('play', () => setIsPlaying(true))
    ws.on('pause', () => setIsPlaying(false))
    ws.on('finish', () => setIsPlaying(false))

    return () => {
      ws.destroy()
      waveSurferRef.current = null
      URL.revokeObjectURL(blobUrl)
    }
  }, [activeSession?.id, disableWaveformAutoLoad])

  useEffect(() => {
    const ws = waveSurferRef.current
    if (!ws) return
    const styles = getComputedStyle(document.documentElement)
    const forest = styles.getPropertyValue('--bg-dark-forest').trim()
    const coral = styles.getPropertyValue('--accent-coral').trim()
    const subtle = styles.getPropertyValue('--border-subtle').trim()

    ws.setOptions({
      waveColor: channelMode === 'all' ? styles.getPropertyValue('--text-muted').trim() : subtle,
      progressColor: channelMode === 'remote' ? coral : forest
    })
  }, [channelMode])

  const sessionTimeline = useMemo(() => {
    if (!activeSession || activeSession.entries.length === 0) return { min: 0, span: 1 }
    const min = activeSession.entries[0]?.seconds ?? 0
    const max = activeSession.entries[activeSession.entries.length - 1]?.seconds ?? min + 40
    return { min, span: Math.max(10, max - min + 10) }
  }, [activeSession])

  const mappedSessionSec =
    sessionTimeline.min + (playSeconds / Math.max(1, audioDuration)) * sessionTimeline.span

  const activeEntryId = useMemo(() => {
    if (!activeSession || !isPlaying) return null
    let found: string | null = null
    for (const entry of activeSession.entries) {
      if (entry.seconds <= mappedSessionSec) {
        found = entry.id
      }
    }
    return found
  }, [activeSession, isPlaying, mappedSessionSec])

  useEffect(() => {
    if (!activeEntryId) return
    const btn = entryRefs.current[activeEntryId]
    if (btn) {
      btn.scrollIntoView({
        block: 'center',
        behavior: reducedMotion ? 'auto' : 'smooth'
      })
    }
  }, [activeEntryId, reducedMotion])

  const seekToEntrySeconds = (entrySec: number) => {
    const ratio = Math.max(0, Math.min(1, (entrySec - sessionTimeline.min) / sessionTimeline.span))
    const targetAudioSec = ratio * audioDuration
    setPlaySeconds(targetAudioSec)
    if (waveSurferRef.current) {
      waveSurferRef.current.seekTo(ratio)
    }
  }

  const handleExportClick = async (format: 'md' | 'txt' | 'srt') => {
    if (!activeSession) return
    const res = await onExportSession(activeSession.id, format)
    if (res.cloudSynced) {
      setPendingExport({
        sessionId: activeSession.id,
        format,
        path: res.exportedPath
      })
    }
  }

  if (sessions.length === 0) {
    return (
      <div
        className={`onrecord-card-tactile flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center ${className}`}
      >
        <span className="eyebrow-kicker">Call archive</span>
        <h2
          className="font-serif-editorial mt-2 text-3xl font-normal"
          style={{ color: 'var(--text-primary)' }}
        >
          No sessions yet
        </h2>
        <p
          className="mt-3 flex items-center gap-2 text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>Press</span>
          <Keycap combo="Ctrl+Alt+R" />
          <span>on your next call.</span>
        </p>
      </div>
    )
  }

  return (
    <div
      className={`onrecord-card-tactile grid grid-cols-1 md:grid-cols-[336px_1fr] overflow-hidden rounded-3xl ${className}`}
      style={{ minHeight: '580px' }}
    >
      {/* LEFT SELECTOR PANEL: Deep Forest Green #123524 with #FF6C4C coral active left bar */}
      <aside
        className="flex flex-col border-b md:border-b-0 md:border-r p-3.5"
        style={{
          borderColor: 'var(--border-strong)',
          backgroundColor: 'var(--bg-dark-forest)',
          color: 'var(--text-on-dark)'
        }}
      >
        <div
          className="pb-3 space-y-3"
          style={{ borderBottom: '1px solid var(--border-on-dark)' }}
        >
          <div className="flex items-center justify-between px-1">
            <span className="eyebrow-kicker" style={{ color: 'var(--text-on-dark-muted)' }}>
              Recorded sessions
            </span>
            <span className="mono-tag" style={{ color: 'var(--accent-mint)' }}>
              {filteredSessions.length} shown
            </span>
          </div>

          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
            <input
              type="text"
              role="searchbox"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder='Search transcripts… use "phrases" or pric*'
              aria-label="Search transcripts"
              className="w-full py-2 pr-8 pl-9 text-xs outline-none onrecord-pill"
              style={{
                backgroundColor: 'var(--bg-app)',
                border: '1.5px solid var(--border-strong)',
                color: 'var(--text-primary)'
              }}
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                className="onrecord-btn absolute top-1/2 right-2 -translate-y-1/2 p-1"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Filter chips */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter sessions"
          >
            <FilterChip
              active={speakerFilter === 'all' && !bookmarksOnly && dateFilter === 'all'}
              label="All"
              onClick={() => {
                setSpeakerFilter('all')
                setBookmarksOnly(false)
                setDateFilter('all')
              }}
            />
            <FilterChip
              active={speakerFilter === 'You'}
              label="You"
              onClick={() => setSpeakerFilter(speakerFilter === 'You' ? 'all' : 'You')}
            />
            <FilterChip
              active={speakerFilter === 'Remote'}
              label="Remote"
              onClick={() => setSpeakerFilter(speakerFilter === 'Remote' ? 'all' : 'Remote')}
            />
            <FilterChip
              active={dateFilter !== 'all'}
              label={
                dateFilter === 'today'
                  ? 'Date range: Today'
                  : dateFilter === 'last7'
                    ? 'Date range: 7d'
                    : 'Date range'
              }
              onClick={() =>
                setDateFilter(
                  dateFilter === 'all' ? 'today' : dateFilter === 'today' ? 'last7' : 'all'
                )
              }
            />
            <FilterChip
              active={bookmarksOnly}
              label="Has bookmarks"
              onClick={() => setBookmarksOnly(!bookmarksOnly)}
            />
          </div>
        </div>

        {/* Virtualized Sessions */}
        <div ref={listParentRef} data-lenis-prevent className="flex-1 overflow-y-auto pt-3">
          {filteredSessions.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-on-dark-muted)' }}>
                No matches for “{debouncedQuery || 'pricing 2'}”. Try fewer words or a prefix like{' '}
                <span className="font-mono-tabular" style={{ color: 'var(--accent-mint)' }}>
                  pric*
                </span>
                .
              </p>
            </div>
          ) : (
            <div
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative'
              }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const item = filteredSessions[virtualRow.index]
                if (!item) return null
                const { session, matches } = item
                const isSelected = activeSession?.id === session.id
                const firstHit = matches[0]?.entry ?? session.entries[0]

                return (
                  <div
                    key={session.id}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`
                    }}
                    className="pb-2"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onSelectSession(session.id)
                        if (matches[0]) seekToEntrySeconds(matches[0].entry.seconds)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectSession(session.id)
                          if (matches[0]) seekToEntrySeconds(matches[0].entry.seconds)
                        }
                      }}
                      className="onrecord-focus-ring relative cursor-pointer overflow-hidden rounded-2xl px-3.5 py-3 text-left"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--bg-dark-forest-hover)'
                          : 'var(--bg-transparent)',
                        border: `1px solid ${
                          isSelected ? 'var(--border-on-dark)' : 'var(--bg-transparent)'
                        }`,
                        transition: reducedMotion
                          ? 'none'
                          : 'background-color 120ms var(--ease-standard)'
                      }}
                    >
                      {/* Coral #FF6C4C active left bar */}
                      {isSelected && (
                        <motion.span
                          layoutId="library-active-indicator"
                          transition={{
                            duration: reducedMotion ? 0 : 0.16,
                            ease: [0.2, 0.8, 0.2, 1]
                          }}
                          className="absolute top-2 bottom-2 left-0 w-1 rounded-full"
                          style={{ backgroundColor: 'var(--accent-coral)' }}
                        />
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="truncate text-sm font-semibold"
                          style={{ color: 'var(--text-on-dark)' }}
                        >
                          {session.title}
                        </span>
                        <span
                          className="mono-tag shrink-0"
                          style={{ color: 'var(--accent-mint)' }}
                        >
                          {session.durationLabel}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                        <span style={{ color: 'var(--text-on-dark-muted)' }}>
                          {session.dateLabel}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {matches.length > 0 && (
                            <span
                              className="px-2 py-0.5 text-xs font-semibold onrecord-pill"
                              style={{
                                backgroundColor: 'var(--cta-lavender)',
                                color: 'var(--text-primary)'
                              }}
                            >
                              {matches.length} {matches.length === 1 ? 'match' : 'matches'}
                            </span>
                          )}
                          {!session.consentNoted && (
                            <span
                              className="px-2 py-0.5 text-xs font-semibold onrecord-pill"
                              style={{
                                backgroundColor: 'var(--accent-amber)',
                                color: 'var(--text-primary)'
                              }}
                            >
                              No consent noted
                            </span>
                          )}
                        </div>
                      </div>

                      {firstHit && (
                        <p
                          className="mt-1.5 line-clamp-1 text-xs"
                          style={{ color: 'var(--text-on-dark-muted)' }}
                        >
                          {highlightText(firstHit.text, debouncedQuery)}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT DETAIL PANEL: Warm Cream #FAF8F4 */}
      {activeSession ? (
        <div className="flex min-w-0 flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
          <header
            className="flex flex-wrap items-start justify-between gap-4 px-6 py-5"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <div className="min-w-0">
              <span className="eyebrow-kicker block">Session detail</span>
              {editingTitle ? (
                <form
                  className="mt-1"
                  onSubmit={(e) => {
                    e.preventDefault()
                    onRenameSession(activeSession.id, draftTitle)
                    setEditingTitle(false)
                  }}
                >
                  <input
                    autoFocus
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onBlur={() => {
                      onRenameSession(activeSession.id, draftTitle)
                      setEditingTitle(false)
                    }}
                    aria-label="Rename session"
                    className="font-serif-editorial px-3 py-1 text-2xl font-normal outline-none onrecord-pill"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1.5px solid var(--border-strong)',
                      color: 'var(--text-primary)'
                    }}
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(activeSession.title)
                    setEditingTitle(true)
                  }}
                  title="Click to rename"
                  className="onrecord-btn group mt-0.5 inline-flex items-center gap-2 text-left"
                >
                  <h2
                    className="font-serif-editorial text-2xl sm:text-3xl font-normal"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {activeSession.title}
                  </h2>
                  <Pencil
                    size={14}
                    className="opacity-0 transition-opacity group-hover:opacity-100"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                </button>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="mono-tag" style={{ color: 'var(--text-muted)' }}>
                  {activeSession.fullDateLabel}
                </span>
                {!activeSession.consentNoted && (
                  <span
                    className="px-2.5 py-0.5 text-xs font-semibold onrecord-pill"
                    style={{
                      backgroundColor: 'var(--accent-amber-bg)',
                      border: '1px solid var(--accent-amber-border)',
                      color: 'var(--state-paused)'
                    }}
                  >
                    No consent noted
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onCopyTranscript(activeSession.id)}
                className="onrecord-btn onrecord-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
              >
                <Copy size={13} aria-hidden="true" />
                <span>Copy transcript</span>
              </button>

              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="onrecord-btn onrecord-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
                  >
                    <Download size={13} aria-hidden="true" />
                    <span>Export</span>
                    <ChevronDown size={12} aria-hidden="true" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 min-w-44 rounded-2xl p-1.5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1.5px solid var(--border-strong)',
                      boxShadow: 'var(--shadow-tactile)'
                    }}
                  >
                    <DropdownMenu.Item
                      onSelect={() => void handleExportClick('md')}
                      className="cursor-pointer rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--bg-surface)]"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Markdown (.md)
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onSelect={() => void handleExportClick('txt')}
                      className="cursor-pointer rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--bg-surface)]"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Plain text (.txt)
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onSelect={() => void handleExportClick('srt')}
                      className="cursor-pointer rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--bg-surface)]"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Subtitles (.srt)
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>

              <button
                type="button"
                onClick={() => onRequestDeleteSession(activeSession.id)}
                className="onrecord-btn onrecord-btn-danger inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          </header>

          {/* Waveform Audio Card */}
          <div
            className="mx-6 mt-5 rounded-2xl p-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                  onClick={() => {
                    if (waveSurferRef.current) {
                      void waveSurferRef.current.playPause()
                    } else {
                      setIsPlaying(!isPlaying)
                    }
                  }}
                  className="onrecord-btn onrecord-btn-dark flex h-9 w-9 items-center justify-center onrecord-pill"
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                </button>
                <div className="font-mono-tabular text-xs font-semibold">
                  <span style={{ color: 'var(--text-primary)' }}>
                    {formatShortDuration(mappedSessionSec)}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {' '}
                    / {activeSession.durationLabel}
                  </span>
                </div>
              </div>

              {/* Channel Toggle: All / You only / Remote only */}
              <div
                role="tablist"
                aria-label="Audio channel isolation"
                className="relative inline-flex items-center p-1 onrecord-pill"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'you', label: 'You only' },
                    { id: 'remote', label: 'Remote only' }
                  ] as const
                ).map((ch) => {
                  const selected = channelMode === ch.id
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setChannelMode(ch.id)}
                      className="relative z-10 px-3 py-1 text-xs font-medium onrecord-pill cursor-pointer"
                      style={{
                        color: selected ? 'var(--text-primary)' : 'var(--text-secondary)'
                      }}
                    >
                      {selected && (
                        <motion.span
                          layoutId="channel-pill-thumb"
                          transition={{
                            duration: reducedMotion ? 0 : 0.16,
                            ease: [0.2, 0.8, 0.2, 1]
                          }}
                          className="absolute inset-0 -z-10 onrecord-pill"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            border: '1px solid var(--border-strong)'
                          }}
                        />
                      )}
                      {ch.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Waveform Scrubber */}
            <div
              className="relative mt-3 rounded-xl px-3 py-1.5"
              style={{
                backgroundColor: 'var(--bg-app)',
                border: '1px solid var(--border-subtle)',
                opacity: channelMode === 'all' ? 1 : 0.9
              }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
                const hoverSec = sessionTimeline.min + ratio * sessionTimeline.span
                setHoverTime({
                  x: e.clientX - rect.left,
                  label: formatShortDuration(hoverSec)
                })
              }}
              onMouseLeave={() => setHoverTime(null)}
            >
              {disableWaveformAutoLoad ? (
                <div className="flex h-12 items-center gap-1 px-1">
                  {Array.from({ length: 48 }).map((_, i) => {
                    const height = 18 + Math.round(Math.abs(Math.sin(i * 0.55)) * 28)
                    const dimmed =
                      (channelMode === 'you' && i % 2 === 1) ||
                      (channelMode === 'remote' && i % 2 === 0)
                    return (
                      <span
                        key={i}
                        className="flex-1 rounded-full"
                        style={{
                          height: `${height}px`,
                          backgroundColor:
                            i < 18
                              ? channelMode === 'remote'
                                ? 'var(--accent-coral)'
                                : 'var(--bg-dark-forest)'
                              : 'var(--border-subtle)',
                          opacity: dimmed ? 0.28 : 1
                        }}
                      />
                    )
                  })}
                </div>
              ) : (
                <div ref={waveformContainerRef} className="w-full" />
              )}

              {hoverTime && (
                <div
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 px-2.5 py-0.5 font-mono-tabular text-xs font-medium onrecord-pill"
                  style={{
                    left: `${hoverTime.x}px`,
                    backgroundColor: 'var(--bg-dark-charcoal)',
                    color: 'var(--text-on-dark)'
                  }}
                >
                  {hoverTime.label}
                </div>
              )}
            </div>
          </div>

          {/* Clickable Spaced Pill-Row Transcript */}
          <div
            ref={transcriptContainerRef}
            data-lenis-prevent
            className="flex-1 overflow-y-auto px-6 py-5 space-y-2.5"
          >
            {activeSession.entries.map((entry) => {
              const isPlayingLine = activeEntryId === entry.id
              const dimmedForChannel =
                (channelMode === 'you' && entry.speaker === 'Remote') ||
                (channelMode === 'remote' && entry.speaker === 'You')

              return (
                <button
                  key={entry.id}
                  ref={(el) => {
                    entryRefs.current[entry.id] = el
                  }}
                  type="button"
                  onClick={() => seekToEntrySeconds(entry.seconds)}
                  className="onrecord-row-pill relative flex w-full items-start gap-3 overflow-hidden px-4 py-3 text-left"
                  style={{
                    borderColor: isPlayingLine ? 'var(--border-strong)' : 'var(--border-subtle)',
                    opacity: dimmedForChannel ? 0.38 : 1
                  }}
                >
                  <AnimatePresence>
                    {isPlayingLine && (
                      <motion.span
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 1.8, ease: 'linear' }}
                        className="pointer-events-none absolute inset-0 origin-left"
                        style={{ backgroundImage: 'var(--sweep-highlight)' }}
                      />
                    )}
                  </AnimatePresence>

                  <span
                    className="relative z-10 font-mono-tabular text-xs font-medium pt-0.5 shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {entry.timestamp}
                  </span>

                  <div className="relative z-10 min-w-0 flex-1 text-sm leading-relaxed">
                    {entry.kind === 'bookmark' ? (
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-semibold"
                        style={{ color: 'var(--state-rec-text)' }}
                      >
                        <Bookmark size={12} aria-hidden="true" />
                        <span>{highlightText(entry.text, debouncedQuery)}</span>
                      </span>
                    ) : entry.kind === 'overlap' && entry.overlapPair ? (
                      <div className="space-y-1.5">
                        <span className="eyebrow-kicker block">Overlap ⇄</span>
                        <div className="flex flex-wrap gap-3">
                          <span className="inline-flex items-baseline gap-1.5">
                            <SpeakerChip speaker="Remote" />
                            <span>{highlightText(entry.overlapPair.remoteText, debouncedQuery)}</span>
                          </span>
                          <span className="inline-flex items-baseline gap-1.5">
                            <SpeakerChip speaker="You" />
                            <span>{highlightText(entry.overlapPair.youText, debouncedQuery)}</span>
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-2.5">
                        {entry.speaker && <SpeakerChip speaker={entry.speaker} />}
                        <span style={{ color: 'var(--text-primary)' }}>
                          {highlightText(entry.text, debouncedQuery)}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div
          className="flex items-center justify-center p-10 text-sm"
          style={{ color: 'var(--text-muted)' }}
        >
          Select a session to read or play back.
        </div>
      )}

      <ExportDialog
        open={!!pendingExport}
        exportPath={pendingExport?.path ?? ''}
        onChooseAnotherFolder={async () => {
          if (!pendingExport) return
          const { sessionId, format } = pendingExport
          setPendingExport(null)
          await onExportSession(sessionId, format, {
            folderPath: 'C:\\Users\\Aarav\\Documents',
            forceAnyway: true
          })
        }}
        onExportAnyway={async () => {
          if (!pendingExport) return
          const { sessionId, format, path } = pendingExport
          setPendingExport(null)
          await onExportSession(sessionId, format, {
            folderPath: path.replace(/\\[^\\]+$/, ''),
            forceAnyway: true
          })
        }}
        onClose={() => setPendingExport(null)}
      />
    </div>
  )
}

const FilterChip: React.FC<{ active: boolean; label: string; onClick: () => void }> = ({
  active,
  label,
  onClick
}) => (
  <button
    type="button"
    onClick={onClick}
    className="onrecord-btn px-2.5 py-1 text-xs font-medium onrecord-pill"
    style={{
      backgroundColor: active ? 'var(--accent-coral)' : 'var(--bg-dark-forest-hover)',
      border: `1px solid ${active ? 'var(--text-on-dark)' : 'var(--border-on-dark)'}`,
      color: active ? 'var(--text-primary)' : 'var(--text-on-dark)'
    }}
  >
    {label}
  </button>
)
