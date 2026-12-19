import { useEffect, useState } from 'react'

interface AvatarProps {
  src?: string
  name?: string
  size?: number
  className?: string
}

export function Avatar({ src = '', name = 'B', size = 36, className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  const showImage = Boolean(src) && !failed

  return (
    <span
      className={`avatar ${className}`.trim()}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="avatar-letter">{(name || 'B').trim().slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  )
}
