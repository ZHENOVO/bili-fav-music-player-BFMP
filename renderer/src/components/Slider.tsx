import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent
} from 'react'
import { clamp } from '@/lib/format'

interface SliderProps {
  value: number
  onChange: (value: number) => void
  ariaLabel: string
  step?: number
  className?: string
}

export function Slider({ value, onChange, ariaLabel, step = 0.05, className = '' }: SliderProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const ratio = clamp(value, 0, 1)

  const updateFromPointer = (clientX: number) => {
    const element = ref.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    if (rect.width <= 0) return
    onChange(clamp((clientX - rect.left) / rect.width, 0, 1))
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    updateFromPointer(event.clientX)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    updateFromPointer(event.clientX)
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    updateFromPointer(event.clientX)
    setDragging(false)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // ignore
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = ratio + step
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = ratio - step
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = 1
    if (next === null) return
    event.preventDefault()
    onChange(clamp(next, 0, 1))
  }

  return (
    <div
      ref={ref}
      className={`range ${dragging ? 'is-dragging' : ''} ${className}`.trim()}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      style={{ '--p': ratio } as CSSProperties}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={handleKeyDown}
    >
      <div className="range-rail">
        <div className="range-fill" />
        <span className="range-thumb" />
      </div>
    </div>
  )
}
