/// <reference types="vite/client" />

import type {
  ApiResult,
  AudioStream,
  Folder,
  Lyrics,
  Media,
  QrLoginState,
  Settings,
  User
} from './types'

declare global {
  interface Window {
    bili?: {
      env: { demo: boolean; captureTheme: string }
      auth: {
        me: () => Promise<ApiResult<User | null>>
        qrGenerate: () => Promise<ApiResult<{ url: string; key: string }>>
        qrPoll: (key: string) => Promise<ApiResult<QrLoginState>>
        onQrProgress?: (callback: (phase: string) => void) => () => void
        cookieLogin: (raw: string) => Promise<ApiResult<User>>
        logout: () => Promise<ApiResult<void>>
      }
      favorites: {
        folders: (force?: boolean) => Promise<ApiResult<Folder[]>>
        resources: (
          mediaId: number,
          page: number,
          force?: boolean
        ) => Promise<ApiResult<{ items: Media[]; hasMore: boolean; total: number }>>
      }
      player: {
        resolve: (bvid: string, force?: boolean) => Promise<ApiResult<AudioStream>>
        lyrics: (bvid: string) => Promise<ApiResult<Lyrics>>
      }
      settings: {
        get: () => Promise<ApiResult<Settings>>
        set: (patch: Partial<Settings>) => Promise<ApiResult<Settings>>
      }
      app: {
        clearCache: () => Promise<ApiResult<boolean>>
        version: () => Promise<ApiResult<string>>
        license: () => Promise<ApiResult<string>>
        openExternal: (url: string) => Promise<ApiResult<boolean>>
      }
      window: {
        minimize: () => void
        toggleMaximize: () => void
        close: () => void
      }
    }
  }
}

export {}
