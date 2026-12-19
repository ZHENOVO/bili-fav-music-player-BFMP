import { useEffect, useRef } from 'react'
import {
  AlertCircle,
  FolderHeart,
  Inbox,
  Loader2,
  Play,
  RefreshCw,
  Shuffle
} from 'lucide-react'
import { VideoCard } from './VideoCard'
import { usePlayer } from '@/state/PlayerContext'
import type { Folder, Media } from '@/types'

interface LibraryProps {
  folder: Folder | null
  items: Media[]
  total: number
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: string
  onRetry: () => void
  onRefresh: () => void
  onLoadMore: () => void
  onPlay: (media: Media) => void
  onPlayAll: (shuffleStart?: boolean) => void
}

const SKELETON_KEYS = Array.from({ length: 12 }, (_, index) => index)

export function Library({
  folder,
  items,
  total,
  loading,
  loadingMore,
  hasMore,
  error,
  onRetry,
  onRefresh,
  onLoadMore,
  onPlay,
  onPlayAll
}: LibraryProps) {
  const { current, isPlaying } = usePlayer()
  const scrollRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [folder?.id])

  useEffect(() => {
    const node = sentinelRef.current
    const root = scrollRef.current
    if (!node || !root || !hasMore || loadingMore || loading || error) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore()
      },
      { root, rootMargin: '280px 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loadingMore, loading, error, onLoadMore, items.length])

  const playableCount = items.filter((item) => item.bvid && item.attr === 0).length
  const displayTotal = total || items.length

  return (
    <div className="library-scroll" ref={scrollRef}>
      <header className="library-head">
        <div className="library-heading">
          <div className="library-eyebrow">
            <FolderHeart size={13} strokeWidth={2.1} />
            <span>收藏夹</span>
          </div>
          <h1 className="library-title">{folder?.title || (error ? '收藏夹' : '正在整理唱片架…')}</h1>
          <p className="library-meta">
            {loading ? (
              <span>正在读取收藏内容…</span>
            ) : (
              <>
                <span>{displayTotal} 个视频</span>
                <span className="meta-dot" aria-hidden="true" />
                <span>视频封面即唱片封面，点击即可播放</span>
              </>
            )}
          </p>
        </div>

        <div className="library-actions">
          <button
            type="button"
            className="icon-button tip"
            onClick={() => onPlayAll(true)}
            data-tip="随机播放一首"
            aria-label="随机播放一首"
            disabled={playableCount === 0 || loading}
          >
            <Shuffle size={16} strokeWidth={1.9} />
          </button>
          <button
            type="button"
            className="icon-button tip"
            onClick={onRefresh}
            data-tip="刷新当前收藏夹"
            aria-label="刷新当前收藏夹"
            disabled={loading || !folder}
          >
            <RefreshCw size={15} strokeWidth={1.9} className={loading ? 'spin' : ''} />
          </button>
          <button
            type="button"
            className="play-all-button"
            onClick={() => onPlayAll(false)}
            disabled={playableCount === 0 || loading}
          >
            <Play size={15} strokeWidth={2.2} fill="currentColor" className="play-offset" />
            播放全部
          </button>
        </div>
      </header>

      {loading ? (
        <div className="media-grid" aria-hidden="true">
          {SKELETON_KEYS.map((key) => (
            <div className="skeleton-card" key={key}>
              <div className="skeleton skeleton-cover" />
              <div className="skeleton skeleton-line" style={{ width: '86%' }} />
              <div className="skeleton skeleton-line short" style={{ width: '48%' }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="state-panel" role="alert">
          <span className="state-icon is-error">
            <AlertCircle size={26} strokeWidth={1.6} />
          </span>
          <div className="state-title">收藏夹读取失败</div>
          <p className="state-desc">{error}</p>
          <button type="button" className="ghost-button" onClick={onRetry}>
            <RefreshCw size={13} strokeWidth={2} />
            重新加载
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="state-panel">
          <span className="state-icon">
            <Inbox size={26} strokeWidth={1.6} />
          </span>
          <div className="state-title">这个收藏夹还是空的</div>
          <p className="state-desc">
            在 B 站 App 或网页端收藏一些视频，再回来点刷新，它们就会出现在这里。
          </p>
          <button type="button" className="ghost-button" onClick={onRefresh}>
            <RefreshCw size={13} strokeWidth={2} />
            刷新看看
          </button>
        </div>
      ) : (
        <>
          <div className="media-grid">
            {items.map((media, index) => (
              <VideoCard
                key={`${media.id}-${media.bvid}`}
                media={media}
                index={index}
                active={current?.bvid === media.bvid}
                playing={current?.bvid === media.bvid && isPlaying}
                onPlay={onPlay}
              />
            ))}
          </div>

          <div ref={sentinelRef} className="library-sentinel" aria-hidden="true" />

          <footer className="library-foot">
            {loadingMore ? (
              <span className="library-loading">
                <Loader2 size={14} className="spin" />
                正在加载更多…
              </span>
            ) : hasMore ? (
              <button type="button" className="ghost-button" onClick={onLoadMore}>
                加载更多
              </button>
            ) : (
              <span className="library-end">已经到底啦 · 共 {items.length} 个视频</span>
            )}
          </footer>
        </>
      )}
    </div>
  )
}
