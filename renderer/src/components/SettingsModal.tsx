import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AudioLines,
  Check,
  ChevronLeft,
  Copyright,
  Database,
  ExternalLink,
  FileText,
  Heart,
  Info,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Scale,
  ShieldCheck,
  Sparkles,
  Sun,
  Type,
  UserRound,
  X
} from 'lucide-react'
import { Avatar } from './Avatar'
import { backend, errorMessage, isAuthError, unwrap } from '@/lib/api'
import { useSettings } from '@/state/SettingsContext'
import { useToast } from '@/state/ToastContext'
import type {
  LyricMotion,
  LyricSize,
  Quality,
  Settings,
  ThemeMode,
  User
} from '@/types'

const AUTHOR_NAME = '不想醒大王'
const AUTHOR_URL = 'https://space.bilibili.com/3493129384626980'
const LICENSE_URL = 'https://polyformproject.org/licenses/noncommercial/1.0.0'

interface QualityOption {
  value: Quality
  label: string
  tag?: string
  desc: string
}

const QUALITY_OPTIONS: QualityOption[] = [
  { value: 'high', label: '高品质', tag: '推荐', desc: '192K · 优先高码率音轨，细节最丰富' },
  { value: 'medium', label: '标准', desc: '132K · 音质与加载速度的平衡' },
  { value: 'low', label: '省流', desc: '64K · 占用流量最小，适合后台轻听' }
]

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'system', label: '跟随系统', icon: Monitor }
]

const LYRIC_SIZE_OPTIONS: Array<{ value: LyricSize; label: string }> = [
  { value: 'compact', label: '紧凑' },
  { value: 'standard', label: '标准' },
  { value: 'large', label: '大号' }
]

const LYRIC_MOTION_OPTIONS: Array<{ value: LyricMotion; label: string }> = [
  { value: 'full', label: '完整' },
  { value: 'subtle', label: '柔和' },
  { value: 'off', label: '关闭' }
]

function qualityLabel(value: Quality): string {
  return QUALITY_OPTIONS.find((option) => option.value === value)?.label || '高品质'
}

function themeLabel(value: ThemeMode): string {
  return THEME_OPTIONS.find((option) => option.value === value)?.label || '深色'
}

interface SettingsModalProps {
  user: User
  onClose: () => void
  onLogout: () => void
}

export function SettingsModal({ user, onClose, onLogout }: SettingsModalProps) {
  const reduceMotion = useReducedMotion()
  const { settings, update } = useSettings()
  const { success, error: toastError, info } = useToast()
  const panelRef = useRef<HTMLDivElement>(null)
  const confirmTimer = useRef<number | null>(null)
  const mainScrollRef = useRef(0)
  const scrollTargetRef = useRef(0)
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [view, setView] = useState<'main' | 'license'>('main')
  const [licenseText, setLicenseText] = useState('')
  const [licenseLoading, setLicenseLoading] = useState(false)
  const [licenseError, setLicenseError] = useState('')

  useEffect(() => {
    panelRef.current?.focus()
    let cancelled = false
    void unwrap(backend.app.version())
      .then((value) => {
        if (!cancelled) setVersion(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current)
    }
  }, [])

  const saveSetting = async (
    key: string,
    patch: Partial<Settings>,
    onSaved?: (saved: Settings) => void
  ) => {
    if (busy) return
    setBusy(key)
    try {
      const saved = await update(patch)
      onSaved?.(saved)
    } catch (caught) {
      if (isAuthError(caught)) {
        onClose()
        window.dispatchEvent(new Event('bfmp:auth-expired'))
      } else {
        toastError('保存设置失败', errorMessage(caught))
      }
    } finally {
      setBusy(null)
    }
  }

  const chooseQuality = (next: Quality) => {
    if (next === settings.quality) return
    void saveSetting(`quality:${next}`, { quality: next }, (saved) => {
      info('音质已切换', `之后播放的歌曲会优先使用「${qualityLabel(saved.quality)}」音轨`)
    })
  }

  const chooseTheme = (next: ThemeMode) => {
    if (next === settings.theme) return
    void saveSetting(`theme:${next}`, { theme: next }, () => {
      if (next === 'system') {
        info('外观跟随系统', '界面会随系统的深浅色设置自动切换')
      }
    })
  }

  const chooseLyricSize = (next: LyricSize) => {
    if (next === settings.lyricSize) return
    void saveSetting(`lyricSize:${next}`, { lyricSize: next })
  }

  const chooseLyricMotion = (next: LyricMotion) => {
    if (next === settings.lyricMotion) return
    void saveSetting(`lyricMotion:${next}`, { lyricMotion: next }, (saved) => {
      if (next === 'subtle') info('歌词动效：柔和', '保留淡入与当前句高亮，关闭逐词上浮和光晕')
      else if (next === 'off') info('歌词动效：关闭', '歌词会即时切换，不再播放入场动画')
      else if (saved.lyricMotion === 'full') info('歌词动效：完整', '逐词上浮、粉色光晕与圆点呼吸已重新开启')
    })
  }

  const loadLicense = () => {
    if (licenseLoading) return
    setLicenseLoading(true)
    setLicenseError('')
    void unwrap(backend.app.license())
      .then((text) => setLicenseText(text))
      .catch((caught) => setLicenseError(errorMessage(caught, '读取许可文件失败')))
      .finally(() => setLicenseLoading(false))
  }

  const openLicense = () => {
    mainScrollRef.current = panelRef.current?.scrollTop ?? 0
    scrollTargetRef.current = 0
    setView('license')
    if (!licenseText) loadLicense()
  }

  const closeLicense = () => {
    scrollTargetRef.current = mainScrollRef.current
    setView('main')
  }

  const restoreViewScroll = () => {
    if (panelRef.current) panelRef.current.scrollTop = scrollTargetRef.current
  }

  const clearCache = async () => {
    if (clearing) return
    setClearing(true)
    try {
      await unwrap(backend.app.clearCache())
      success('缓存已清理', '接口、音轨地址与歌词缓存已清空，不影响收藏夹与登录状态')
    } catch (caught) {
      toastError('清理缓存失败', errorMessage(caught))
    } finally {
      setClearing(false)
    }
  }

  const handleLogout = () => {
    if (!confirmLogout) {
      setConfirmLogout(true)
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current)
      confirmTimer.current = window.setTimeout(() => setConfirmLogout(false), 3600)
      return
    }
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current)
    onLogout()
  }

  const openExternal = (url: string) => {
    void backend.app.openExternal(url)
  }

  return (
    <div className="modal-root">
      <motion.div
        className="modal-backdrop"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        aria-hidden="true"
      />
      <motion.div
        ref={panelRef}
        className={`settings-panel ${view === 'license' ? 'is-license' : ''}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.97 }}
        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
      >
        <header className="settings-head">
          <div className="settings-head-main">
            {view === 'license' ? (
              <button
                type="button"
                className="icon-button subtle settings-back"
                onClick={closeLicense}
                aria-label="返回设置"
              >
                <ChevronLeft size={18} strokeWidth={2} />
              </button>
            ) : null}
            <div>
              <h2 id="settings-title">{view === 'license' ? '使用许可协议' : '设置'}</h2>
              <p>
                {view === 'license'
                  ? 'BFMP · bili-fav-music-player · 仅限非商业用途'
                  : '账号、外观、歌词、音质与本地缓存'}
              </p>
            </div>
          </div>
          <button type="button" className="icon-button subtle" onClick={onClose} aria-label="关闭设置">
            <X size={17} strokeWidth={1.9} />
          </button>
        </header>

        <AnimatePresence mode="wait" initial={false}>
          {view === 'license' ? (
            <motion.div
              key="license"
              className="license-view"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -10 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              onAnimationStart={restoreViewScroll}
            >
              <div className="license-summary">
                <ShieldCheck size={20} strokeWidth={1.9} />
                <div>
                  <strong>PolyForm Noncommercial License 1.0.0</strong>
                  <p>
                    BFMP（bili-fav-music-player）仅授权用于非商业目的。你可以个人使用、学习研究、修改与分享，但不得用于任何商业用途。
                  </p>
                </div>
              </div>

              <ul className="license-points">
                <li>
                  <strong>允许</strong>
                  <span>个人学习、研究、自用、非营利项目与 hobby 创作。</span>
                </li>
                <li>
                  <strong>禁止</strong>
                  <span>出售、出租、付费服务、广告变现、企业内部经营使用，或整合进商业产品。</span>
                </li>
                <li>
                  <strong>署名</strong>
                  <span>分发时须保留作者「{AUTHOR_NAME}」、版权声明与完整许可文本。</span>
                </li>
                <li>
                  <strong>保护</strong>
                  <span>不得移除或规避程序中的版权标识、完整性校验与其他技术保护措施。</span>
                </li>
                <li>
                  <strong>无担保</strong>
                  <span>软件按「现状」提供，不附带任何明示或默示担保。</span>
                </li>
              </ul>

              <div className="license-notice">
                <Copyright size={14} strokeWidth={2} />
                <span>
                  Copyright © 2026 {AUTHOR_NAME} · BFMP / bili-fav-music-player. All rights reserved.
                </span>
              </div>

              <div className="license-full-head">
                <h3>许可全文</h3>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => openExternal(LICENSE_URL)}
                >
                  PolyForm 官方页面
                  <ExternalLink size={12} strokeWidth={2} />
                </button>
              </div>
              <div className="license-full" aria-label="许可全文">
                {licenseLoading ? (
                  <div className="license-loading">
                    <Loader2 size={16} className="spin" />
                    正在读取许可全文…
                  </div>
                ) : licenseError ? (
                  <div className="license-error">
                    <span>{licenseError}</span>
                    <button type="button" className="ghost-button" onClick={loadLicense}>
                      重试
                    </button>
                  </div>
                ) : (
                  <pre>{licenseText}</pre>
                )}
              </div>

              <div className="license-actions">
                <button type="button" className="ghost-button" onClick={closeLicense}>
                  <ChevronLeft size={13} strokeWidth={2} />
                  返回设置
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="main"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 12 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              onAnimationStart={restoreViewScroll}
            >
              <section className="settings-section">
                <div className="settings-label">
                  <UserRound size={13} strokeWidth={2} />
                  账号
                </div>
                <div className="settings-account">
                  <Avatar src={user.face} name={user.name} size={44} />
                  <div className="settings-account-text">
                    <strong>{user.name}</strong>
                    <span>
                      UID {user.mid}
                      {user.level > 0 ? ` · LV${user.level}` : ''}
                      {user.vip ? ' · 大会员' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`logout-button ${confirmLogout ? 'is-confirming' : ''}`.trim()}
                    onClick={handleLogout}
                  >
                    <LogOut size={13} strokeWidth={2} />
                    {confirmLogout ? '再次点击确认退出' : '退出登录'}
                  </button>
                </div>
              </section>

              <section className="settings-section">
                <div className="settings-label">
                  <Palette size={13} strokeWidth={2} />
                  外观主题
                </div>
                <div className="segmented" role="radiogroup" aria-label="界面主题">
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon
                    const active = settings.theme === option.value
                    const key = `theme:${option.value}`
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`segment ${active ? 'is-active' : ''}`.trim()}
                        onClick={() => chooseTheme(option.value)}
                        disabled={Boolean(busy)}
                      >
                        {busy === key ? (
                          <Loader2 size={14} className="spin" />
                        ) : (
                          <Icon size={14} strokeWidth={2} />
                        )}
                        <span>{option.label}</span>
                      </button>
                    )
                  })}
                </div>
                <p className="settings-hint">
                  当前为「{themeLabel(settings.theme)}」主题。选择跟随系统时，界面会随 Windows 深浅色设置自动切换并立即生效。
                </p>
              </section>

              <section className="settings-section">
                <div className="settings-label">
                  <Type size={13} strokeWidth={2} />
                  歌词显示
                </div>
                <div className="setting-group">
                  <div className="setting-group-head">
                    <strong>歌词字号</strong>
                    <span>调整沉浸播放页的字幕大小</span>
                  </div>
                  <div className="segmented compact" role="radiogroup" aria-label="歌词字号">
                    {LYRIC_SIZE_OPTIONS.map((option) => {
                      const active = settings.lyricSize === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`segment ${active ? 'is-active' : ''}`.trim()}
                          onClick={() => chooseLyricSize(option.value)}
                          disabled={Boolean(busy)}
                        >
                          {busy === `lyricSize:${option.value}` ? (
                            <Loader2 size={13} className="spin" />
                          ) : null}
                          <span>{option.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="setting-group">
                  <div className="setting-group-head">
                    <strong>歌词动效</strong>
                    <span>逐词上浮、光晕与圆点呼吸</span>
                  </div>
                  <div className="segmented compact" role="radiogroup" aria-label="歌词动效">
                    {LYRIC_MOTION_OPTIONS.map((option) => {
                      const active = settings.lyricMotion === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`segment ${active ? 'is-active' : ''}`.trim()}
                          onClick={() => chooseLyricMotion(option.value)}
                          disabled={Boolean(busy)}
                        >
                          {busy === `lyricMotion:${option.value}` ? (
                            <Loader2 size={13} className="spin" />
                          ) : option.value === 'full' ? (
                            <Sparkles size={13} strokeWidth={2} />
                          ) : null}
                          <span>{option.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p className="settings-hint">
                  完整：逐词上浮、粉色光晕与圆点呼吸；柔和：仅保留淡入与当前句高亮；关闭：歌词即时切换。系统开启「减少动态效果」时始终自动降级。
                </p>
              </section>

              <section className="settings-section">
                <div className="settings-label">
                  <AudioLines size={13} strokeWidth={2} />
                  播放音质
                </div>
                <div className="quality-options" role="radiogroup" aria-label="播放音质">
                  {QUALITY_OPTIONS.map((option) => {
                    const active = option.value === settings.quality
                    const busyQuality = busy === `quality:${option.value}`
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`quality-option ${active ? 'is-active' : ''}`.trim()}
                        onClick={() => chooseQuality(option.value)}
                        disabled={Boolean(busy)}
                      >
                        <span className="quality-radio" aria-hidden="true" />
                        <span className="quality-text">
                          <span className="quality-name">
                            {option.label}
                            {option.tag ? <em>{option.tag}</em> : null}
                          </span>
                          <span className="quality-desc">{option.desc}</span>
                        </span>
                        <span className="quality-check" aria-hidden="true">
                          {busyQuality ? (
                            <Loader2 size={15} className="spin" />
                          ) : active ? (
                            <Check size={16} strokeWidth={2.4} />
                          ) : null}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <p className="settings-hint">
                  音质切换后，下一首播放的歌曲生效；实际音质取决于视频提供的音轨。
                </p>
              </section>

              <section className="settings-section">
                <div className="settings-label">
                  <Database size={13} strokeWidth={2} />
                  缓存
                </div>
                <div className="setting-row">
                  <div className="setting-row-text">
                    <strong>清理本地缓存</strong>
                    <span>清空收藏夹、音轨地址与歌词的临时缓存，不影响账号登录。</span>
                  </div>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => void clearCache()}
                    disabled={clearing}
                  >
                    {clearing ? (
                      <Loader2 size={13} className="spin" />
                    ) : (
                      <Database size={13} strokeWidth={2} />
                    )}
                    {clearing ? '清理中…' : '清理'}
                  </button>
                </div>
              </section>

              <section className="settings-section">
                <div className="settings-label">
                  <Info size={13} strokeWidth={2} />
                  关于与许可
                </div>

                <div className="author-card">
                  <span className="author-avatar" aria-hidden="true">
                    {AUTHOR_NAME.slice(0, 1)}
                  </span>
                  <div className="author-card-text">
                    <span className="author-eyebrow">
                      <Heart size={11} strokeWidth={2.2} />
                      作者 · Author
                    </span>
                    <strong>{AUTHOR_NAME}</strong>
                    <span className="author-role">BFMP · bili-fav-music-player</span>
                  </div>
                  <button
                    type="button"
                    className="ghost-button author-link"
                    onClick={() => openExternal(AUTHOR_URL)}
                    title="在浏览器打开作者的 B 站个人空间"
                  >
                    B 站主页
                    <ExternalLink size={12} strokeWidth={2} />
                  </button>
                </div>

                <div className="settings-about-card">
                  <ShieldCheck size={16} strokeWidth={1.9} />
                  <p>
                    BFMP 只通过 B 站只读接口读取收藏夹、视频信息、音频流与字幕，不提供下载、批量抓取或任何修改账号数据的操作。登录凭证经系统级加密后仅保存在本机。
                  </p>
                </div>

                <div className="license-row">
                  <div className="license-row-text">
                    <strong>
                      <Scale size={13} strokeWidth={2} />
                      非商业使用许可
                    </strong>
                    <span>PolyForm Noncommercial 1.0.0 · 禁止任何商业用途</span>
                  </div>
                  <button type="button" className="ghost-button" onClick={openLicense}>
                    <FileText size={13} strokeWidth={2} />
                    查看协议
                  </button>
                </div>

                <div className="settings-about-foot">
                  <span className="settings-version">
                    BFMP v{version || '1.0.0'} · Electron
                  </span>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => openExternal('https://www.bilibili.com')}
                  >
                    访问 B 站
                    <ExternalLink size={12} strokeWidth={2} />
                  </button>
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
