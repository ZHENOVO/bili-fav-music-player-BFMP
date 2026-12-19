import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent
} from 'react'
import { clamp, formatTime } from '@/lib/format'
import { usePlayer } from '@/state/PlayerContext'

export function ProgressBar({ className = '' }: { className?: string }) {
  const { time, duration, seek } = usePlayer()
  const railRef = useRef<HTMLDivElement>(null)
  const [dragRatio, setDragRatio] = useState<number | null>(null)

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
  const rawRatio = safeDuration > 0 ? clamp(time / safeDuration, 0, 1) : 0
  const ratio = dragRatio !== null ? dragRatio : rawRatio
  const displayTime = dragRatio !== null ? dragRatio * safeDuration : time
  const scrubbing = dragRatio !== null

  const ratioFromPointer = (clientX: number): number => {
    const element = railRef.current
    if (!element) return 0
    const rect = element.getBoundingClientRect()
    if (rect.width <= 0) return 0
    return clamp((clientX - rect.left) / rect.width, 0, 1)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (safeDuration <= 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragRatio(ratioFromPointer(event.clientX))
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRatio === null) return
    setDragRatio(ratioFromPointer(event.clientX))
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRatio === null) return
    const next = ratioFromPointer(event.clientX)
    setDragRatio(null)
    if (safeDuration > 0) seek(next * safeDuration)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // ignore
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (safeDuration <= 0) return
    let value: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') value = time + 5
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') value = time - 5
    else if (event.key === 'PageUp') value = time + 15
    else if (event.key === 'PageDown') value = time - 15
    else if (event.key === 'Home') value = 0
    else if (event.key === 'End') value = safeDuration
    if (value === null) return
    event.preventDefault()
    seek(clamp(value, 0, safeDuration))
  }

  return (
    <div className={`progress ${scrubbing ? 'is-scrubbing' : ''} ${className}`.trim()}>
      <span className="progress-time">{formatTime(displayTime)}</span>
      <div
        ref={railRef}
        className="progress-hit"
        role="slider"
        tabIndex={0}
        aria-label="播放进度"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(displayTime)}
        aria-valuetext={`${formatTime(displayTime)} / ${formatTime(safeDuration)}`}
        style={{ '--p': ratio } as CSSProperties}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragRatio(null)}
        onKeyDown={handleKeyDown}
      >
        <div className="progress-rail">
          <div className="progress-fill" />
          <span className="progress-thumb" />
        </div>
      </div>
      <span className="progress-time end">{formatTime(safeDuration)}</span>
    </div>
  )
}
