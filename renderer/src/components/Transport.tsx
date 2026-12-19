import { Loader2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react'
import { usePlayer } from '@/state/PlayerContext'

export function Transport({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const {
    current,
    isPlaying,
    isLoading,
    repeat,
    shuffle,
    toggle,
    next,
    prev,
    cycleRepeat,
    toggleShuffle
  } = usePlayer()

  const large = size === 'lg'
  const iconSize = large ? 20 : 18
  const playIconSize = large ? 24 : 20
  const disabled = !current

  const repeatTip = repeat === 'off' ? '循环播放：关闭' : repeat === 'all' ? '列表循环' : '单曲循环'
  const repeatIconSize = large ? 19 : 17

  return (
    <div className={`transport transport-${size}`} role="group" aria-label="播放控制">
      <button
        type="button"
        className={`transport-btn tip ${shuffle ? 'is-active' : ''}`}
        onClick={toggleShuffle}
        data-tip={shuffle ? '随机播放：开' : '随机播放：关'}
        aria-label="随机播放"
        aria-pressed={shuffle}
        disabled={disabled}
      >
        <Shuffle size={large ? 18 : 16} strokeWidth={1.9} />
      </button>

      <button
        type="button"
        className="transport-btn tip"
        onClick={prev}
        data-tip="上一首"
        aria-label="上一首"
        disabled={disabled}
      >
        <SkipBack size={iconSize} strokeWidth={1.9} fill="currentColor" />
      </button>

      <button
        type="button"
        className="play-button tip"
        onClick={toggle}
        data-tip={isPlaying ? '暂停' : '播放'}
        aria-label={isLoading ? '正在加载音频' : isPlaying ? '暂停' : '播放'}
        disabled={disabled || isLoading}
      >
        {isLoading ? (
          <Loader2 size={playIconSize} className="spin" />
        ) : isPlaying ? (
          <Pause size={playIconSize} strokeWidth={1.9} fill="currentColor" />
        ) : (
          <Play
            size={playIconSize}
            strokeWidth={1.9}
            fill="currentColor"
            className="play-offset"
          />
        )}
      </button>

      <button
        type="button"
        className="transport-btn tip"
        onClick={next}
        data-tip="下一首"
        aria-label="下一首"
        disabled={disabled}
      >
        <SkipForward size={iconSize} strokeWidth={1.9} fill="currentColor" />
      </button>

      <button
        type="button"
        className={`transport-btn tip ${repeat !== 'off' ? 'is-active' : ''}`}
        onClick={cycleRepeat}
        data-tip={repeatTip}
        aria-label={repeatTip}
        aria-pressed={repeat !== 'off'}
        disabled={disabled}
      >
        {repeat === 'one' ? (
          <Repeat1 size={repeatIconSize} strokeWidth={1.9} />
        ) : (
          <Repeat size={repeatIconSize} strokeWidth={1.9} />
        )}
        {repeat !== 'off' ? <span className="transport-dot" aria-hidden="true" /> : null}
      </button>
    </div>
  )
}
