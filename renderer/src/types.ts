export interface User {
  mid: number
  name: string
  face: string
  level: number
  vip: boolean
}

export interface Folder {
  id: number
  title: string
  count: number
  attr: number
}

export interface Media {
  id: number
  bvid: string
  title: string
  cover: string
  duration: number
  upper: string
  upperMid: number
  face: string
  intro: string
  page: number
  attr: number
  play: number
  favTime: number
}

export interface LyricLine {
  from: number
  to: number
  text: string
}

export interface Lyrics {
  lines: LyricLine[]
  source: 'ai' | 'cc' | 'none'
  label?: string
  aiStatus?: number
  message?: string
}

export interface AudioStream {
  url: string
  backups?: string[]
  cid: number
  quality: string
  mime?: string
  duration?: number
  expiresAt: number
}

export type Quality = 'high' | 'medium' | 'low'
export type ThemeMode = 'dark' | 'light' | 'system'
export type LyricSize = 'compact' | 'standard' | 'large'
export type LyricMotion = 'full' | 'subtle' | 'off'

export interface Settings {
  quality: Quality
  theme: ThemeMode
  lyricSize: LyricSize
  lyricMotion: LyricMotion
}

export interface ApiErrorPayload {
  code: string | number
  message: string
  auth?: boolean
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiErrorPayload }

export interface QrLoginState {
  status: 'waiting' | 'scanned' | 'expired' | 'success'
  user?: User
}
