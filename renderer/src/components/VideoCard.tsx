import { Pause, Play, UserRound } from 'lucide-react'
import { MediaImage } from './MediaImage'
import { formatTime } from '@/lib/format'
import type { Media } from '@/types'

interface VideoCardProps {
  media: Media
  index: number
  active: boolean
  playing: boolean
  onPlay: (media: Media) => void
}

export function VideoCard({ media, index, active, playing, onPlay }: VideoCardProps) {
  const invalid = !media.bvid || media.attr !== 0
  const showPause = active && playing

  return (
    <article
      className={`video-card ${active ? 'is-current' : ''} ${invalid ? 'is-invalid' : ''}`.trim()}
    >
      <button
        type="button"
        className="card-cover"
        onClick={() => onPlay(media)}
        disabled={invalid}
        aria-label={
          invalid ? `${media.title}（已失效）` : `${showPause ? '暂停' : '播放'} ${media.title}`
        }
      >
        <MediaImage src={media.cover} alt={media.title} size={480} eager={index < 8} />
        <span className="card-shade" aria-hidden="true" />

        {active ? (
          <span className={`card-eq ${playing ? 'is-playing' : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        ) : null}

        {invalid ? (
          <span className="card-invalid-badge">已失效</span>
        ) : (
          <>
            {media.duration > 0 ? (
              <span className="card-duration">{formatTime(media.duration)}</span>
            ) : null}
            <span className="card-play" aria-hidden="true">
              {showPause ? (
                <Pause size={16} strokeWidth={2.2} fill="currentColor" />
              ) : (
                <Play size={16} strokeWidth={2.2} fill="currentColor" className="play-offset" />
              )}
            </span>
          </>
        )}
      </button>

      <div className="card-info">
        <button
          type="button"
          className="card-title"
          onClick={() => onPlay(media)}
          disabled={invalid}
          title={media.title}
        >
          {media.title}
        </button>
        <span className="card-upper">
          <UserRound size={11} strokeWidth={2} />
          <span>{media.upper || '未知 UP 主'}</span>
        </span>
      </div>
    </article>
  )
}
