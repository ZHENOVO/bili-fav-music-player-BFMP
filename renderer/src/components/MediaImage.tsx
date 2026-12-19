import { useEffect, useRef, useState } from 'react'
import { Music2 } from 'lucide-react'
import { coverUrl, rawCoverUrl } from '@/lib/format'

interface MediaImageProps {
  src?: string
  alt: string
  size?: number
  className?: string
  eager?: boolean
  round?: boolean
}

export function MediaImage({
  src = '',
  alt,
  size = 480,
  className = '',
  eager = false,
  round = false
}: MediaImageProps) {
  const [stage, setStage] = useState<0 | 1 | 2>(src ? 0 : 2)
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)

  const primary = coverUrl(src, size)
  const raw = rawCoverUrl(src)
  const finalSrc = stage === 0 ? primary : stage === 1 ? raw : ''

  useEffect(() => {
    setStage(src ? 0 : 2)
    setLoaded(false)
  }, [src])

  // 已缓存的图片（或 data URI）可能在事件绑定前就完成加载，这里补一次同步检查
  useEffect(() => {
    const img = imgRef.current
    if (!img) return
    if (img.complete && img.naturalWidth > 0) setLoaded(true)
  }, [finalSrc])

  const handleError = () => {
    setLoaded(false)
    if (stage === 0 && raw && raw !== primary) setStage(1)
    else setStage(2)
  }

  return (
    <div
      className={`media-image ${round ? 'is-round' : ''} ${loaded ? 'is-loaded' : ''} ${className}`.trim()}
    >
      {finalSrc ? (
        <img
          ref={imgRef}
          key={finalSrc}
          src={finalSrc}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={handleError}
        />
      ) : null}
      <span className="media-image-fallback" aria-hidden="true">
        <Music2 strokeWidth={1.4} />
      </span>
    </div>
  )
}
