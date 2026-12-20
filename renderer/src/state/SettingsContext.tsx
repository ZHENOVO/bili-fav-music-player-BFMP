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
import { backend, unwrap } from '@/lib/api'
import type { Settings, ThemeMode } from '@/types'

export const DEFAULT_SETTINGS: Settings = {
  quality: 'high',
  theme: 'dark',
  lyricSize: 'standard',
  lyricMotion: 'full'
}

const THEME_CACHE_KEY = 'bfmp.theme'
const LEGACY_THEME_KEY = 'bilim.theme'
const VALID_THEMES: ThemeMode[] = ['dark', 'light', 'system']
const CAPTURE_THEME: ThemeMode | '' =
  typeof window !== 'undefined' &&
  VALID_THEMES.includes(window.bili?.env.captureTheme as ThemeMode)
    ? (window.bili?.env.captureTheme as ThemeMode)
    : ''

function readCachedTheme(): ThemeMode {
  if (CAPTURE_THEME) return CAPTURE_THEME
  try {
    const raw =
      window.localStorage.getItem(THEME_CACHE_KEY) ||
      window.localStorage.getItem(LEGACY_THEME_KEY)
    if (raw && VALID_THEMES.includes(raw as ThemeMode)) return raw as ThemeMode
  } catch {
    // ignore storage failures
  }
  return 'dark'
}

function resolveTheme(theme: ThemeMode): 'dark' | 'light' {
  if (theme !== 'system') return theme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyDocumentTheme(theme: ThemeMode) {
  const resolved = resolveTheme(theme)
  document.documentElement.dataset.theme = resolved
  document.documentElement.dataset.themeMode = theme
  document.documentElement.style.colorScheme = resolved
  if (CAPTURE_THEME) return
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, theme)
  } catch {
    // ignore storage failures
  }
}

interface SettingsContextValue {
  settings: Settings
  loaded: boolean
  update: (patch: Partial<Settings>) => Promise<Settings>
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => ({
    ...DEFAULT_SETTINGS,
    theme: readCachedTheme()
  }))
  const [loaded, setLoaded] = useState(false)
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  useEffect(() => {
    let cancelled = false
    void unwrap(backend.settings.get())
      .then((saved) => {
        if (cancelled) return
        setSettings({ ...DEFAULT_SETTINGS, ...saved })
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    applyDocumentTheme(settings.theme)
    if (settings.theme !== 'system') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => applyDocumentTheme('system')
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [settings.theme])

  const update = useCallback(async (patch: Partial<Settings>): Promise<Settings> => {
    const previous = settingsRef.current
    const optimistic = { ...previous, ...patch }
    setSettings(optimistic)
    try {
      const saved = await unwrap(backend.settings.set(patch))
      const next = { ...DEFAULT_SETTINGS, ...saved }
      setSettings(next)
      return next
    } catch (error) {
      setSettings(previous)
      throw error
    }
  }, [])

  const value = useMemo(
    () => ({ settings, loaded, update }),
    [settings, loaded, update]
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext)
  if (!value) throw new Error('useSettings 必须在 SettingsProvider 内使用')
  return value
}
