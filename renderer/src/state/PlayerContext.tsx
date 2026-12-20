import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { backend, errorMessage, isAuthError, isDemo, unwrap } from '@/lib/api'
import { demoLyrics } from '@/lib/demo'
import { coverUrl } from '@/lib/format'
import type { AudioStream, Lyrics, Media } from '@/types'
import { useToast } from './ToastContext'

export type RepeatMode = 'off' | 'all' | 'one'

export interface PlayerValue {
  current: Media | null
  isPlaying: boolean
  isLoading: boolean
  time: number
  duration: number
  volume: number
  muted: boolean
  repeat: RepeatMode
  shuffle: boolean
  lyrics: Lyrics | null
  lyricsLoading: boolean
  audioQuality: string
  play: (media: Media, list: Media[]) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (time: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  cycleRepeat: () => void
  toggleShuffle: () => void
  stop: () => void
}

const PlayerContext = createContext<PlayerValue | null>(null)

function isValid(media: Media): boolean {
  return Boolean(media?.bvid) && media.attr === 0
}

function readVolume(): number {
  if (isDemo) return 0.8
  try {
    const raw =
      window.localStorage.getItem('bfmp.volume') ?? window.localStorage.getItem('bilim.volume')
    if (raw === null) return 0.8
    const value = Number(raw)
    if (Number.isFinite(value)) return Math.min(1, Math.max(0, value))
  } catch {
    // ignore
  }
  return 0.8
}

function readMuted(): boolean {
  if (isDemo) return false
  try {
    const raw =
      window.localStorage.getItem('bfmp.muted') ?? window.localStorage.getItem('bilim.muted')
    return raw === '1'
  } catch {
    return false
  }
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const { error: toastError } = useToast()

  const [current, setCurrent] = useState<Media | null>(null)
  const [queue, setQueue] = useState<Media[]>([])
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(readVolume)
  const [muted, setMutedState] = useState(readMuted)
  const [repeat, setRepeat] = useState<RepeatMode>('off')
  const [shuffle, setShuffle] = useState(false)
  const [lyrics, setLyrics] = useState<Lyrics | null>(null)
  const [lyricsLoading, setLyricsLoading] = useState(false)
  const [audioQuality, setAudioQuality] = useState('')

  const currentRef = useRef<Media | null>(null)
  const queueRef = useRef<Media[]>([])
  const repeatRef = useRef<RepeatMode>('off')
  const shuffleRef = useRef(false)
  const timeRef = useRef(0)
  const durationRef = useRef(0)
  const streamRef = useRef<AudioStream | null>(null)
  const loadToken = useRef(0)
  const retriedResolve = useRef(false)
  const suppressErrors = useRef(false)
  const toggleRef = useRef<() => void>(() => undefined)
  const nextRef = useRef<(auto?: boolean) => void>(() => undefined)
  const prevRef = useRef<() => void>(() => undefined)

  const notifyAuthExpired = useCallback(() => {
    window.dispatchEvent(new Event('bfmp:auth-expired'))
  }, [])

  useEffect(() => {
    currentRef.current = current
    queueRef.current = queue
    repeatRef.current = repeat
    shuffleRef.current = shuffle
    durationRef.current = duration || current?.duration || 0
  }, [current, queue, repeat, shuffle, duration])

  useEffect(() => {
    timeRef.current = time
  }, [time])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volume
    audio.muted = muted
  }, [volume, muted])

  useEffect(() => {
    if (isDemo) return
    try {
      window.localStorage.setItem('bfmp.volume', String(volume))
      window.localStorage.setItem('bfmp.muted', muted ? '1' : '0')
    } catch {
      // ignore
    }
  }, [isDemo, volume, muted])

  const playTrack = useCallback(
    async (media: Media, list: Media[]) => {
      const audio = audioRef.current
      const token = loadToken.current + 1
      loadToken.current = token
      suppressErrors.current = true
      retriedResolve.current = false
      streamRef.current = null
      currentRef.current = media
      queueRef.current = list
      timeRef.current = 0
      durationRef.current = media.duration || 0

      setCurrent(media)
      setQueue(list)
      setIsPlaying(false)
      setIsLoading(true)
      setTime(0)
      setDuration(media.duration || 0)
      setLyrics(null)
      setLyricsLoading(true)
      setAudioQuality('')

      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }

      if (isDemo) {
        window.setTimeout(() => {
          if (loadToken.current !== token) return
          suppressErrors.current = false
          setIsLoading(false)
          setIsPlaying(true)
          setLyrics(demoLyrics)
          setLyricsLoading(false)
          setAudioQuality('192K')
          const startAt = Math.min(38, Math.max(0, (media.duration || 214) - 5))
          timeRef.current = startAt
          setTime(startAt)
        }, 420)
        return
      }

      void unwrap(backend.player.lyrics(media.bvid))
        .then((result) => {
          if (loadToken.current !== token) return
          setLyrics(result)
          setLyricsLoading(false)
        })
        .catch((error: unknown) => {
          if (loadToken.current !== token) return
          setLyrics({ lines: [], source: 'none', message: errorMessage(error) })
          setLyricsLoading(false)
          if (isAuthError(error)) notifyAuthExpired()
        })

      let stream: AudioStream
      try {
        stream = await unwrap(backend.player.resolve(media.bvid))
      } catch (error) {
        if (loadToken.current !== token) return
        suppressErrors.current = false
        setIsLoading(false)
        setIsPlaying(false)
        if (isAuthError(error)) notifyAuthExpired()
        toastError('无法播放', errorMessage(error, '没有获取到可播放的音频'))
        return
      }

      if (loadToken.current !== token) return

      streamRef.current = stream
      setAudioQuality(stream.quality)
      if (stream.duration && stream.duration > 0) {
        durationRef.current = stream.duration
        setDuration(stream.duration)
      }

      const target = audioRef.current
      if (!target) return

      const urls = [stream.url, ...(stream.backups || [])].filter(Boolean)
      let started = false
      let blocked = false

      for (const url of urls) {
        if (loadToken.current !== token) return
        try {
          target.src = url
          target.load()
          await target.play()
          started = true
          break
        } catch (error) {
          if ((error as DOMException)?.name === 'NotAllowedError') {
            blocked = true
            break
          }
        }
      }

      suppressErrors.current = false
      if (loadToken.current !== token) return

      if (!started) {
        setIsLoading(false)
        setIsPlaying(false)
        if (blocked) {
          toastError('需要手动播放', '请点击播放按钮开始播放')
        } else {
          toastError('无法播放', '音频地址不可用，请稍后重试')
        }
        return
      }

      setIsLoading(false)
    },
    [isDemo, notifyAuthExpired, toastError]
  )

  const toggle = useCallback(() => {
    if (!currentRef.current || isLoading) return

    if (isDemo) {
      setIsPlaying((previous) => !previous)
      return
    }

    const audio = audioRef.current
    if (!audio || !streamRef.current) {
      if (currentRef.current) void playTrack(currentRef.current, queueRef.current)
      return
    }

    if (audio.paused) {
      if (audio.ended) audio.currentTime = 0
      void audio.play().catch(() => {
        toastError('播放失败', '无法继续播放，请重试')
      })
    } else {
      audio.pause()
    }
  }, [isDemo, isLoading, playTrack, toastError])

  const seek = useCallback(
    (value: number) => {
      const max = durationRef.current || 0
      const target = Math.max(0, max > 0 ? Math.min(value, max) : value)
      timeRef.current = target
      setTime(target)
      if (isDemo) return
      const audio = audioRef.current
      if (audio && Number.isFinite(audio.duration)) {
        try {
          audio.currentTime = target
        } catch {
          // ignore
        }
      }
    },
    [isDemo]
  )

  const advance = useCallback(
    (auto = false) => {
      const media = currentRef.current
      const list = queueRef.current.filter(isValid)
      if (!media || list.length === 0) return

      if (auto && repeatRef.current === 'one') {
        if (isDemo) {
          timeRef.current = 0
          setTime(0)
          setIsPlaying(true)
        } else {
          const audio = audioRef.current
          if (audio) {
            audio.currentTime = 0
            void audio.play().catch(() => undefined)
          }
        }
        return
      }

      const currentIndex = list.findIndex((item) => item.bvid === media.bvid)
      let target = -1

      if (shuffleRef.current && list.length > 1) {
        do {
          target = Math.floor(Math.random() * list.length)
        } while (target === currentIndex)
      } else {
        target = currentIndex + 1
        if (target >= list.length) {
          if (auto && repeatRef.current !== 'all') {
            setIsPlaying(false)
            return
          }
          target = 0
        }
      }

      if (target < 0) target = 0
      void playTrack(list[target], list)
    },
    [isDemo, playTrack]
  )

  const next = useCallback(() => advance(false), [advance])

  const prev = useCallback(() => {
    const media = currentRef.current
    if (!media) return
    if (timeRef.current > 3) {
      seek(0)
      return
    }
    const list = queueRef.current.filter(isValid)
    if (list.length === 0) return
    const currentIndex = list.findIndex((item) => item.bvid === media.bvid)
    const target = currentIndex <= 0 ? list.length - 1 : currentIndex - 1
    void playTrack(list[target], list)
  }, [playTrack, seek])

  const play = useCallback(
    (media: Media, list: Media[]) => {
      if (!isValid(media)) {
        toastError('无法播放', '这个视频已经失效了')
        return
      }
      const playable = (list.length > 0 ? list : [media]).filter(isValid)
      if (playable.length === 0) return

      if (currentRef.current?.bvid === media.bvid) {
        if (isDemo || streamRef.current) {
          toggle()
          return
        }
      }

      void playTrack(media, playable)
    },
    [isDemo, playTrack, toastError, toggle]
  )

  const stop = useCallback(() => {
    loadToken.current += 1
    currentRef.current = null
    queueRef.current = []
    streamRef.current = null
    retriedResolve.current = false
    suppressErrors.current = false
    setCurrent(null)
    setQueue([])
    setIsPlaying(false)
    setIsLoading(false)
    setTime(0)
    setDuration(0)
    setLyrics(null)
    setLyricsLoading(false)
    setAudioQuality('')
    timeRef.current = 0
    durationRef.current = 0
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  const setVolume = useCallback((value: number) => {
    const nextValue = Math.min(1, Math.max(0, value))
    setVolumeState(nextValue)
    if (nextValue > 0) setMutedState(false)
  }, [])

  const toggleMute = useCallback(() => setMutedState((previous) => !previous), [])

  const cycleRepeat = useCallback(() => {
    setRepeat((previous) => (previous === 'off' ? 'all' : previous === 'all' ? 'one' : 'off'))
  }, [])

  const toggleShuffle = useCallback(() => setShuffle((previous) => !previous), [])

  useEffect(() => {
    toggleRef.current = toggle
    nextRef.current = advance
    prevRef.current = prev
  }, [toggle, advance, prev])

  useEffect(() => {
    if (!isDemo || !isPlaying || !current) return
    const timer = window.setInterval(() => {
      const limit = durationRef.current || current.duration || 0
      const nextTime = timeRef.current + 1
      if (limit > 0 && nextTime >= limit) {
        timeRef.current = limit
        setTime(limit)
        nextRef.current(true)
        return
      }
      timeRef.current = nextTime
      setTime(nextTime)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isDemo, isPlaying, current])

  const handleAudioError = useCallback(() => {
    if (isDemo || suppressErrors.current) return
    const audio = audioRef.current
    const media = currentRef.current
    const stream = streamRef.current
    if (!audio || !media || !stream) return
    if (audio.error?.code === 1) return

    if (!retriedResolve.current) {
      retriedResolve.current = true
      suppressErrors.current = true
      setIsLoading(true)
      const token = loadToken.current
      void unwrap(backend.player.resolve(media.bvid, true))
        .then((fresh) => {
          if (loadToken.current !== token) return
          streamRef.current = fresh
          setAudioQuality(fresh.quality)
          audio.src = fresh.url
          audio.load()
          return audio.play()
        })
        .then(() => {
          if (loadToken.current !== token) return
          suppressErrors.current = false
          setIsLoading(false)
        })
        .catch((error: unknown) => {
          if (loadToken.current !== token) return
          suppressErrors.current = false
          setIsLoading(false)
          setIsPlaying(false)
          if (isAuthError(error)) notifyAuthExpired()
          toastError('播放失败', errorMessage(error, '音频地址可能已经过期'))
        })
      return
    }

    setIsLoading(false)
    setIsPlaying(false)
    toastError('播放失败', '音频地址可能已经过期，请重新点击播放')
  }, [isDemo, notifyAuthExpired, toastError])

  const handleTimeUpdate = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    const value = audio.currentTime
    timeRef.current = value
    setTime(value)
  }, [])

  const handleDurationChange = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    const value = audio.duration
    if (Number.isFinite(value) && value > 0) {
      durationRef.current = value
      setDuration(value)
    }
  }, [])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    if (!current) {
      try {
        navigator.mediaSession.metadata = null
      } catch {
        // ignore
      }
      return
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.upper || 'BFMP',
        album: 'BFMP · 收藏夹音乐',
        artwork: current.cover
          ? [{ src: coverUrl(current.cover, 512), sizes: '512x512', type: 'image/webp' }]
          : []
      })
    } catch {
      // ignore
    }
  }, [current])

  useEffect(() => {
    if (isDemo || !('mediaSession' in navigator)) return
    const handlers: Array<[MediaSessionAction, (() => void) | null]> = [
      ['play', () => toggleRef.current()],
      ['pause', () => toggleRef.current()],
      ['previoustrack', () => prevRef.current()],
      ['nexttrack', () => nextRef.current(false)]
    ]
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // action may be unsupported
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          navigator.mediaSession.setActionHandler(action, null)
        } catch {
          // ignore
        }
      }
    }
  }, [isDemo])

  const value = useMemo<PlayerValue>(
    () => ({
      current,
      isPlaying,
      isLoading,
      time,
      duration,
      volume,
      muted,
      repeat,
      shuffle,
      lyrics,
      lyricsLoading,
      audioQuality,
      play,
      toggle,
      next,
      prev,
      seek,
      setVolume,
      toggleMute,
      cycleRepeat,
      toggleShuffle,
      stop
    }),
    [
      current,
      isPlaying,
      isLoading,
      time,
      duration,
      volume,
      muted,
      repeat,
      shuffle,
      lyrics,
      lyricsLoading,
      audioQuality,
      play,
      toggle,
      next,
      prev,
      seek,
      setVolume,
      toggleMute,
      cycleRepeat,
      toggleShuffle,
      stop
    ]
  )

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={handleTimeUpdate}
        onDurationChange={handleDurationChange}
        onLoadedMetadata={handleDurationChange}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => nextRef.current(true)}
        onError={handleAudioError}
      />
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerValue {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('usePlayer 必须在 PlayerProvider 内使用')
  return context
}
