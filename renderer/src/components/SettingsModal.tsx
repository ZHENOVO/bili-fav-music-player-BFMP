import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AudioLines,
  Check,
  Database,
  ExternalLink,
  Info,
  Loader2,
  LogOut,
  ShieldCheck,
  UserRound,
  X
} from 'lucide-react'
import { Avatar } from './Avatar'
import { backend, errorMessage, isAuthError, unwrap } from '@/lib/api'
import { useToast } from '@/state/ToastContext'
import type { Quality, User } from '@/types'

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

function qualityLabel(value: Quality): string {
  return QUALITY_OPTIONS.find((option) => option.value === value)?.label || '高品质'
}

interface SettingsModalProps {
  user: User
  quality: Quality
  onQualityChange: (quality: Quality) => void
  onClose: () => void
  onLogout: () => void
}

export function SettingsModal({
  user,
  quality,
  onQualityChange,
  onClose,
  onLogout
}: SettingsModalProps) {
  const reduceMotion = useReducedMotion()
  const { success, error: toastError, info } = useToast()
  const panelRef = useRef<HTMLDivElement>(null)
  const confirmTimer = useRef<number | null>(null)
  const [version, setVersion] = useState('')
  const [busyQuality, setBusyQuality] = useState<Quality | null>(null)
  const [clearing, setClearing] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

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

  const chooseQuality = async (next: Quality) => {
    if (next === quality || busyQuality) return
    setBusyQuality(next)
    try {
      const saved = await unwrap(backend.settings.set({ quality: next }))
      onQualityChange(saved.quality)
      info('音质已切换', `之后播放的歌曲会优先使用「${qualityLabel(saved.quality)}」音轨`)
    } catch (caught) {
      if (isAuthError(caught)) {
        onClose()
        window.dispatchEvent(new Event('bilim:auth-expired'))
      } else {
        toastError('保存设置失败', errorMessage(caught))
      }
    } finally {
      setBusyQuality(null)
    }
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

  const openSite = () => {
    void backend.app.openExternal('https://www.bilibili.com')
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
        className="settings-panel"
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
          <div>
            <h2 id="settings-title">设置</h2>
            <p>账号、音质与本地缓存</p>
          </div>
          <button type="button" className="icon-button subtle" onClick={onClose} aria-label="关闭设置">
            <X size={17} strokeWidth={1.9} />
          </button>
        </header>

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
            <AudioLines size={13} strokeWidth={2} />
            播放音质
          </div>
          <div className="quality-options" role="radiogroup" aria-label="播放音质">
            {QUALITY_OPTIONS.map((option) => {
              const active = option.value === quality
              const busy = busyQuality === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`quality-option ${active ? 'is-active' : ''}`.trim()}
                  onClick={() => void chooseQuality(option.value)}
                  disabled={Boolean(busyQuality)}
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
                    {busy ? (
                      <Loader2 size={15} className="spin" />
                    ) : active ? (
                      <Check size={16} strokeWidth={2.4} />
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="settings-hint">音质切换后，下一首播放的歌曲生效；实际音质取决于视频提供的音轨。</p>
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
              {clearing ? <Loader2 size={13} className="spin" /> : <Database size={13} strokeWidth={2} />}
              {clearing ? '清理中…' : '清理'}
            </button>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-label">
            <Info size={13} strokeWidth={2} />
            关于 BiliM
          </div>
          <div className="settings-about-card">
            <ShieldCheck size={16} strokeWidth={1.9} />
            <p>
              BiliM 只通过 B 站只读接口读取收藏夹、视频信息、音频流与字幕，不提供下载、批量抓取或任何修改账号数据的操作。登录凭证经系统级加密后仅保存在本机。
            </p>
          </div>
          <div className="settings-about-foot">
            <span className="settings-version">BiliM{version ? ` v${version}` : ''} · Electron</span>
            <button type="button" className="link-button" onClick={openSite}>
              访问 B 站
              <ExternalLink size={12} strokeWidth={2} />
            </button>
          </div>
        </section>
      </motion.div>
    </div>
  )
}
