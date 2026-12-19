import type { CSSProperties } from 'react'

export function Logo({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo-mark ${className}`.trim()}
      style={{ '--logo-size': `${size}px` } as CSSProperties}
      aria-hidden="true"
    />
  )
}
