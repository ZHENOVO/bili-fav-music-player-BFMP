import { MicVocal, Music2 } from 'lucide-react'
import { MediaImage } from './MediaImage'
import { ProgressBar } from './ProgressBar'
import { Transport } from './Transport'
import { VolumeControl } from './VolumeControl'
import { usePlayer } from '@/state/PlayerContext'

export function PlayerBar({ onOpenNowPlaying }: { onOpenNowPlaying: () => void }) {
  const { current } = usePlayer()

  return (
    <footer className="player-bar" aria-label="播放控制栏">
      <div className="player-now">
        {current ? (
          <>
            <button
              type="button"
              className="player-cover"
              onClick={onOpenNowPlaying}
              aria-label="打开沉浸播放页"
              title="打开沉浸播放页"
            >
              <MediaImage src={current.cover} alt={current.title} size={160} eager />
            </button>
            <div className="player-info">
              <button
                type="button"
                className="player-title"
                onClick={onOpenNowPlaying}
                title={current.title}
              >
                {current.title}
              </button>
              <span className="player-upper">{current.upper || '未知 UP 主'}</span>
            </div>
          </>
        ) : (
          <>
            <span className="player-cover is-empty" aria-hidden="true">
              <Music2 size={20} strokeWidth={1.6} />
            </span>
            <div className="player-info">
              <span className="player-empty-title">还没有播放的音乐</span>
              <span className="player-upper">从收藏夹挑一首开始吧</span>
            </div>
          </>
        )}
      </div>

      <div className="player-center">
        <Transport size="md" />
        <ProgressBar />
      </div>

      <div className="player-extra">
        <VolumeControl />
        <button
          type="button"
          className="lyrics-toggle tip"
          onClick={onOpenNowPlaying}
          data-tip="沉浸播放与歌词"
          aria-label="打开沉浸播放与歌词"
          disabled={!current}
        >
          <MicVocal size={14} strokeWidth={1.9} />
          <span>歌词</span>
        </button>
      </div>
    </footer>
  )
}
