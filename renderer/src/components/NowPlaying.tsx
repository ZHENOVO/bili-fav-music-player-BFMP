import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Captions,
  CaptionsOff,
  ChevronDown,
  ExternalLink,
  Sparkles
} from 'lucide-react'
import { MediaImage } from './MediaImage'
import { ProgressBar } from './ProgressBar'
import { Transport } from './Transport'
import { VolumeControl } from './VolumeControl'
import { backend } from '@/lib/api'
import { formatCount, rawCoverUrl, videoUrl } from '@/lib/format'
import { usePlayer } from '@/state/PlayerContext'
import { useSettings } from '@/state/SettingsContext'
import type { Lyrics } from '@/types'

const EMPTY_LINES: Lyrics['lines'] = []

const WORD_SEGMENTER =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
    : null

interface LyricToken {
  text: string
  animated: boolean
  delay: number
}

function segmentLyric(text: string): LyricToken[] {
  const parts: string[] = []
  if (WORD_SEGMENTER) {
    for (const part of WORD_SEGMENTER.segment(text)) parts.push(part.segment)
  } else {
    parts.push(...Array.from(text))
  }

  let tokenIndex = 0
  return parts.map((part) => {
    if (/^\s+$/.test(part)) return { text: part, animated: false, delay: 0 }
    const current = tokenIndex
    tokenIndex += 1
    return {
      text: part,
      animated: true,
      // Eased spacing: the first words land first, the tail catches up as one wave.
      delay: Math.round(Math.sqrt(current) * 34)
    }
  })
}

interface LyricsPanelProps {
  lyrics: Lyrics | null
  loading: boolean
  playing: boolean
  time: number
  onSeek: (time: number) => void
}

function LyricsPanel({ lyrics, loading, playing, time, onSeek }: LyricsPanelProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([])
  const lastLyrics = useRef<Lyrics | null>(null)
  const previousActive = useRef<number | null>(null)
  const previousLyrics = useRef<Lyrics | null>(null)
  const [entranceArmed, setEntranceArmed] = useState(false)
  const reduceMotion = useReducedMotion()
  const lines = lyrics?.lines || EMPTY_LINES

  const active = useMemo(() => {
    let found = -1
    for (let index = 0; index < lines.length; index += 1) {
      if (lines[index].from <= time + 0.2) found = index
      else break
    }
    return found
  }, [lines, time])

  const tokensByLine = useMemo(() => lines.map((line) => segmentLyric(line.text)), [lines])

  useEffect(() => {
    const viewport = viewportRef.current
    const lyricsChanged = lastLyrics.current !== lyrics
    lastLyrics.current = lyrics
    if (!viewport || active < 0) return
    const element = lineRefs.current[active]
    if (!element) return
    const top = element.offsetTop - viewport.clientHeight / 2 + element.offsetHeight / 2
    viewport.scrollTo({
      top: Math.max(0, top),
      behavior: lyricsChanged || reduceMotion ? 'auto' : 'smooth'
    })
  }, [active, lyrics, reduceMotion])

  // Skip the word-rise on first render so it never stacks on the Now Playing entrance.
  useEffect(() => {
    const lyricsChanged = previousLyrics.current !== lyrics
    const previous = previousActive.current
    previousLyrics.current = lyrics
    previousActive.current = active
    if (lyricsChanged) {
      setEntranceArmed(false)
      return
    }
    if (previous !== null && previous !== active && active >= 0) {
      setEntranceArmed(true)
    }
  }, [active, lyrics])

  if (loading) {
    return (
      <div className="lyric-skeleton" aria-label="正在加载歌词" role="status">
        <span className="skeleton" style={{ width: '72%' }} />
        <span className="skeleton" style={{ width: '54%' }} />
        <span className="skeleton" style={{ width: '82%' }} />
        <span className="skeleton" style={{ width: '46%' }} />
        <span className="skeleton" style={{ width: '64%' }} />
        <span className="skeleton" style={{ width: '38%' }} />
      </div>
    )
  }

  if (lines.length === 0) {
    return (
      <div className="lyrics-empty">
        <span className="lyrics-empty-icon">
          <CaptionsOff size={24} strokeWidth={1.6} />
        </span>
        <strong>{lyrics?.message ? '暂时拿不到歌词' : '这首歌还没有字幕'}</strong>
        <p>
          {lyrics?.message ||
            'AI 字幕需要在 B 站播放页开启。可以换一首歌，或者为这个视频开启 AI 字幕后再来听。'}
        </p>
      </div>
    )
  }

  return (
    <div className="lyrics-viewport" ref={viewportRef}>
      <div className="lyrics-list">
        {lines.map((line, index) => {
          const isActive = index === active
          const state = isActive ? 'is-active' : index < active ? 'is-past' : ''
          const tokens = tokensByLine[index] || []
          const className = [
            'lyric-line',
            state,
            isActive && entranceArmed ? 'is-entering' : '',
            isActive && playing ? 'is-playing' : ''
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={`${index}-${line.from}`}
              ref={(node) => {
                lineRefs.current[index] = node
              }}
              type="button"
              className={className}
              onClick={() => onSeek(Math.max(0, line.from + 0.01))}
              title="点击跳到这一句"
            >
              <span className="lyric-wash" aria-hidden="true" />
              <span className="lyric-text">
                {tokens.map((token, tokenIndex) =>
                  token.animated ? (
                    <span
                      key={tokenIndex}
                      className="lyric-token"
                      style={{ animationDelay: `${token.delay}ms` }}
                    >
                      {token.text}
                    </span>
                  ) : (
                    <Fragment key={tokenIndex}>{token.text}</Fragment>
                  )
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function NowPlaying({ onClose, folderTitle = '' }: { onClose: () => void; folderTitle?: string }) {
  const {
    current,
    isPlaying,
    lyrics,
    lyricsLoading,
    time,
    audioQuality,
    seek
  } = usePlayer()
  const { settings } = useSettings()
  const reduceMotion = useReducedMotion()

  if (!current) return null

  const backdrop = current.cover ? rawCoverUrl(current.cover) : ''
  const vinylArt = current.cover ? rawCoverUrl(current.cover) : ''

  return (
    <motion.div
      className="now-playing"
      data-lyric-size={settings.lyricSize}
      data-lyric-motion={settings.lyricMotion}
      role="dialog"
      aria-label="正在播放"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 26 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      transition={{ duration: 0.36, ease: [0.23, 1, 0.32, 1] }}
    >
      <div
        className="np-backdrop"
        style={backdrop ? { backgroundImage: `url("${backdrop.replace(/"/g, '%22')}")` } : undefined}
        aria-hidden="true"
      />
      <div className="np-shade" aria-hidden="true" />

      <header className="np-top">
        <button type="button" className="np-pill" onClick={onClose}>
          <ChevronDown size={15} strokeWidth={2.1} />
          收起
        </button>
        <div className="np-source">
          <span className="np-source-dot" aria-hidden="true" />
          {folderTitle ? `正在播放 · ${folderTitle}` : '正在播放'}
        </div>
        <button
          type="button"
          className="np-pill"
          onClick={() => void backend.app.openExternal(videoUrl(current.bvid))}
        >
          <ExternalLink size={13} strokeWidth={2} />
          在 B 站打开
        </button>
      </header>

      <div className="np-main">
        <section className="np-left" aria-label="当前曲目">
          <div className="np-stage">
            <div className="np-sleeve">
              <MediaImage src={current.cover} alt={current.title} size={640} eager />
            </div>
            <div className="np-vinyl-shell" aria-hidden="true">
              <div className={`np-vinyl ${isPlaying ? 'is-spinning' : ''}`.trim()}>
                <div
                  className="np-vinyl-art"
                  style={
                    vinylArt
                      ? { backgroundImage: `url("${vinylArt.replace(/"/g, '%22')}")` }
                      : undefined
                  }
                />
                <span className="np-vinyl-hole" />
              </div>
              <span className="np-vinyl-sheen" />
            </div>
          </div>

          <div className="np-meta">
            <h1 className="np-title" title={current.title}>
              {current.title}
            </h1>
            <div className="np-sub">
              <span className="np-upper">{current.upper || '未知 UP 主'}</span>
              {current.play > 0 ? (
                <>
                  <span className="meta-dot" aria-hidden="true" />
                  <span>{formatCount(current.play)} 播放</span>
                </>
              ) : null}
              {audioQuality ? (
                <span className="np-badge is-quality">{audioQuality}</span>
              ) : null}
              {lyrics?.source === 'ai' ? (
                <span className="np-badge is-ai">
                  <Sparkles size={11} strokeWidth={2} />
                  AI 字幕
                </span>
              ) : null}
            </div>
          </div>
        </section>

        <section className="np-right" aria-label="歌词">
          <div className="np-lyrics-head">
            <h2>歌词</h2>
            {lyrics?.source === 'ai' ? (
              <span className="np-ai-badge">
                <Sparkles size={11} strokeWidth={2} />
                AI 字幕
              </span>
            ) : lyrics?.source === 'cc' ? (
              <span className="np-cc-badge">
                <Captions size={12} strokeWidth={2} />
                CC 字幕
              </span>
            ) : null}
            {lyrics?.label ? <span className="np-lyrics-label">{lyrics.label}</span> : null}
          </div>
          <LyricsPanel
            lyrics={lyrics}
            loading={lyricsLoading}
            playing={isPlaying}
            time={time}
            onSeek={seek}
          />
        </section>
      </div>

      <footer className="np-dock">
        <ProgressBar />
        <div className="np-dock-row">
          <span className="np-dock-info">
            {lyrics?.source === 'ai'
              ? 'AI 字幕同步中'
              : lyrics?.source === 'cc'
                ? 'CC 字幕同步中'
                : '正在播放'}
          </span>
          <Transport size="lg" />
          <div className="np-dock-volume">
            <VolumeControl />
          </div>
        </div>
      </footer>
    </motion.div>
  )
}
