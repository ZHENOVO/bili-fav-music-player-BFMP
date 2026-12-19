import { Volume1, Volume2, VolumeX } from 'lucide-react'
import { Slider } from './Slider'
import { usePlayer } from '@/state/PlayerContext'

export function VolumeControl() {
  const { volume, muted, setVolume, toggleMute } = usePlayer()
  const silent = muted || volume === 0
  const Icon = silent ? VolumeX : volume < 0.5 ? Volume1 : Volume2

  return (
    <div className="volume-control">
      <button
        type="button"
        className="icon-button tip"
        onClick={toggleMute}
        data-tip={muted ? '取消静音' : '静音'}
        aria-label={muted ? '取消静音' : '静音'}
        aria-pressed={muted}
      >
        <Icon size={17} strokeWidth={1.8} />
      </button>
      <Slider
        value={silent ? 0 : volume}
        onChange={setVolume}
        ariaLabel="音量"
        className="volume-slider"
      />
    </div>
  )
}
