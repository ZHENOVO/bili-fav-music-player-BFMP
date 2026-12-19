import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Library } from './Library'
import { NowPlaying } from './NowPlaying'
import { PlayerBar } from './PlayerBar'
import { SettingsModal } from './SettingsModal'
import { Sidebar } from './Sidebar'
import { backend, errorMessage, isAuthError, isDemo, unwrap } from '@/lib/api'
import { usePlayer } from '@/state/PlayerContext'
import { useToast } from '@/state/ToastContext'
import type { Folder, Media, Quality, User } from '@/types'

export interface InitialView {
  nowPlaying: boolean
  settings: boolean
}

interface WorkspaceProps {
  user: User
  initialView: InitialView
  onLogout: () => void
}

function isValidMedia(media: Media): boolean {
  return Boolean(media?.bvid) && media.attr === 0
}

export function Workspace({ user, initialView, onLogout }: WorkspaceProps) {
  const toast = useToast()
  const player = usePlayer()
  const { play, toggle, toggleShuffle, shuffle, current } = player

  const [folders, setFolders] = useState<Folder[]>([])
  const [foldersLoading, setFoldersLoading] = useState(true)
  const [foldersError, setFoldersError] = useState('')
  const [activeId, setActiveId] = useState<number | null>(null)

  const [items, setItems] = useState<Media[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [itemsLoading, setItemsLoading] = useState(false)
  const [moreLoading, setMoreLoading] = useState(false)
  const [itemsError, setItemsError] = useState('')

  const [quality, setQuality] = useState<Quality>('high')
  const [settingsOpen, setSettingsOpen] = useState(initialView.settings)
  const [nowOpen, setNowOpen] = useState(initialView.nowPlaying)

  const listToken = useRef(0)
  const pageRef = useRef(0)
  const moreInflight = useRef(false)
  const autoPlayed = useRef(false)

  const notifyAuthExpired = useCallback(() => {
    window.dispatchEvent(new Event('bilim:auth-expired'))
  }, [])

  const loadFolders = useCallback(
    async (force = false) => {
      setFoldersLoading(true)
      setFoldersError('')
      try {
        const list = await unwrap(backend.favorites.folders(force))
        setFolders(list)
        setActiveId((previous) => {
          if (previous && list.some((folder) => folder.id === previous)) return previous
          const preferred = list.find((folder) => folder.attr === 0) || list[0]
          return preferred ? preferred.id : null
        })
      } catch (caught) {
        if (isAuthError(caught)) {
          notifyAuthExpired()
          return
        }
        setFoldersError(errorMessage(caught, '读取收藏夹列表失败'))
      } finally {
        setFoldersLoading(false)
      }
    },
    [notifyAuthExpired]
  )

  const loadPage = useCallback(
    async (folderId: number, page: number, replace: boolean, force = false) => {
      const token = replace ? ++listToken.current : listToken.current
      if (replace) {
        setItemsLoading(true)
        setItemsError('')
        setItems([])
        setTotal(0)
        setHasMore(false)
        setMoreLoading(false)
        pageRef.current = 0
      } else {
        setMoreLoading(true)
      }

      try {
        const result = await unwrap(backend.favorites.resources(folderId, page, force))
        if (token !== listToken.current) return
        pageRef.current = page
        setItems((previous) => {
          if (replace) return result.items
          const seen = new Set(previous.map((item) => `${item.id}:${item.bvid}`))
          return [...previous, ...result.items.filter((item) => !seen.has(`${item.id}:${item.bvid}`))]
        })
        setTotal((previous) => result.total || (replace ? result.items.length : previous))
        setHasMore(replace ? result.hasMore : result.hasMore && result.items.length > 0)
      } catch (caught) {
        if (token !== listToken.current) return
        if (isAuthError(caught)) {
          notifyAuthExpired()
          return
        }
        const message = errorMessage(caught, '读取收藏夹内容失败')
        if (replace) setItemsError(message)
        else toast.error('加载更多失败', message)
      } finally {
        if (replace) moreInflight.current = false
        if (token === listToken.current) {
          setItemsLoading(false)
          setMoreLoading(false)
          moreInflight.current = false
        }
      }
    },
    [notifyAuthExpired, toast]
  )

  useEffect(() => {
    void loadFolders(false)
  }, [loadFolders])

  useEffect(() => {
    let cancelled = false
    void unwrap(backend.settings.get())
      .then((settings) => {
        if (!cancelled) setQuality(settings.quality)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (activeId == null) return
    void loadPage(activeId, 1, true, false)
  }, [activeId, loadPage])

  // 用于截图 / 深链：在 #nowplaying 视图下自动播放收藏夹里的一首歌
  useEffect(() => {
    if (!initialView.nowPlaying || autoPlayed.current) return
    if (itemsLoading || items.length === 0) return
    const playable = items.filter(isValidMedia)
    if (playable.length === 0) return
    autoPlayed.current = true
    const pick = playable[Math.min(4, playable.length - 1)]
    play(pick, playable)
  }, [initialView.nowPlaying, items, itemsLoading, play])

  const activeFolder = useMemo(
    () => folders.find((folder) => folder.id === activeId) || null,
    [folders, activeId]
  )

  const playableItems = useMemo(() => items.filter(isValidMedia), [items])

  const handlePlay = useCallback(
    (media: Media) => {
      play(media, playableItems.length > 0 ? playableItems : [media])
    },
    [play, playableItems]
  )

  const handlePlayAll = useCallback(
    (shuffleStart = false) => {
      if (playableItems.length === 0) {
        toast.info('这里还没有可播放的视频')
        return
      }
      if (shuffleStart) {
        if (!shuffle) toggleShuffle()
        const pick = playableItems[Math.floor(Math.random() * playableItems.length)]
        play(pick, playableItems)
        return
      }
      play(playableItems[0], playableItems)
    },
    [play, playableItems, shuffle, toast, toggleShuffle]
  )

  const refreshActive = useCallback(() => {
    if (activeId == null) return
    void loadPage(activeId, 1, true, true)
  }, [activeId, loadPage])

  const loadMore = useCallback(() => {
    if (activeId == null || itemsLoading || moreLoading || moreInflight.current || !hasMore) return
    moreInflight.current = true
    void loadPage(activeId, pageRef.current + 1, false, false)
  }, [activeId, hasMore, itemsLoading, loadPage, moreLoading])

  const refreshFolders = useCallback(() => {
    void loadFolders(true)
  }, [loadFolders])

  const openNowPlaying = useCallback(() => {
    if (!current) return
    setNowOpen(true)
  }, [current])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key === 'Escape') {
        if (settingsOpen) {
          event.preventDefault()
          setSettingsOpen(false)
          return
        }
        if (nowOpen) {
          event.preventDefault()
          setNowOpen(false)
        }
        return
      }
      if (event.code !== 'Space' && event.key !== ' ') return
      if (event.ctrlKey || event.metaKey || event.altKey || settingsOpen) return
      const target = event.target instanceof Element ? event.target : null
      if (target) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
        if (target instanceof HTMLElement && target.isContentEditable) return
        if (target.getAttribute('role') === 'slider') return
        if (tag === 'BUTTON' || tag === 'A') {
          try {
            if (target.matches(':focus-visible')) return
          } catch {
            return
          }
        }
      }
      if (!current) return
      event.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [current, nowOpen, settingsOpen, toggle])

  return (
    <div className="workspace">
      <div className="workspace-top">
        <Sidebar
          user={user}
          demo={isDemo}
          folders={folders}
          foldersLoading={foldersLoading}
          foldersError={foldersError}
          activeFolderId={activeId}
          onSelectFolder={setActiveId}
          onRefreshFolders={refreshFolders}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={onLogout}
        />
        <main className="main-area">
          <Library
            folder={activeFolder}
            items={items}
            total={total}
            loading={itemsLoading}
            loadingMore={moreLoading}
            hasMore={hasMore}
            error={itemsError}
            onRetry={refreshActive}
            onRefresh={refreshActive}
            onLoadMore={loadMore}
            onPlay={handlePlay}
            onPlayAll={handlePlayAll}
          />
        </main>
      </div>

      <PlayerBar onOpenNowPlaying={openNowPlaying} />

      <AnimatePresence>
        {nowOpen && current ? (
          <NowPlaying
            key="now-playing"
            onClose={() => setNowOpen(false)}
            folderTitle={activeFolder?.title || ''}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {settingsOpen ? (
          <SettingsModal
            key="settings"
            user={user}
            quality={quality}
            onQualityChange={setQuality}
            onClose={() => setSettingsOpen(false)}
            onLogout={onLogout}
          />
        ) : null}
      </AnimatePresence>
    </div>
  )
}
