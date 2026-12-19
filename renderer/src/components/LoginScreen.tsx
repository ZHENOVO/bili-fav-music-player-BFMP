import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent
} from 'react'
import QRCode from 'qrcode'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock3,
  KeyRound,
  Loader2,
  LockKeyhole,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles
} from 'lucide-react'
import { backend, errorMessage, unwrap } from '@/lib/api'
import type { User } from '@/types'
import { Logo } from './Logo'

type Phase = 'loading' | 'ready' | 'scanned' | 'expired' | 'error' | 'success'

interface LoginScreenProps {
  onSuccess: (user: User) => void
  initialError?: string
}

export function LoginScreen({ onSuccess, initialError = '' }: LoginScreenProps) {
  const [phase, setPhase] = useState<Phase>('loading')
  const [qr, setQr] = useState<{ key: string; image: string } | null>(null)
  const [error, setError] = useState(initialError)
  const [cookieOpen, setCookieOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [cookieText, setCookieText] = useState('')
  const [cookieBusy, setCookieBusy] = useState(false)
  const [cookieError, setCookieError] = useState('')

  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess
  const successTimer = useRef<number | null>(null)

  const generate = useCallback(async () => {
    setPhase('loading')
    setSyncing(false)
    setError('')
    setQr(null)
    try {
      const info = await unwrap(backend.auth.qrGenerate())
      const image = await QRCode.toDataURL(info.url, {
        width: 440,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0b0b10', light: '#ffffff' }
      })
      setQr({ key: info.key, image })
      setPhase('ready')
    } catch (caught) {
      setPhase('error')
      setError(errorMessage(caught, '获取登录二维码失败，请检查网络'))
    }
  }, [])

  useEffect(() => {
    void generate()
  }, [generate])

  useEffect(() => {
    const off = window.bili?.auth?.onQrProgress?.((progressPhase) => {
      setSyncing(progressPhase === 'syncing')
    })
    return () => {
      off?.()
    }
  }, [])

  useEffect(() => {
    return () => {
      if (successTimer.current) window.clearTimeout(successTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!qr || (phase !== 'ready' && phase !== 'scanned')) return
    let cancelled = false
    let timer = 0

    const tick = async () => {
      try {
        const result = await unwrap(backend.auth.qrPoll(qr.key))
        if (cancelled) return
        setSyncing(false)

        if (result.status === 'success' && result.user) {
          setPhase('success')
          setError('')
          const user = result.user
          successTimer.current = window.setTimeout(() => onSuccessRef.current(user), 650)
          return
        }
        if (result.status === 'expired') {
          setPhase('expired')
          return
        }
        if (result.status === 'scanned') {
          setPhase((previous) => (previous === 'scanned' ? previous : 'scanned'))
        }
        setError((previous) => (previous ? '' : previous))
        timer = window.setTimeout(tick, 2200)
      } catch (caught) {
        if (cancelled) return
        setSyncing(false)
        setError(errorMessage(caught, '网络波动，正在重试…'))
        timer = window.setTimeout(tick, 4200)
      }
    }

    timer = window.setTimeout(tick, 1600)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [qr, phase])

  const submitCookie = async (event: FormEvent) => {
    event.preventDefault()
    if (cookieBusy) return
    if (!cookieText.trim()) {
      setCookieError('请先粘贴包含 SESSDATA 的 Cookie')
      return
    }
    setCookieBusy(true)
    setCookieError('')
    try {
      const user = await unwrap(backend.auth.cookieLogin(cookieText))
      onSuccessRef.current(user)
    } catch (caught) {
      setCookieError(errorMessage(caught, 'Cookie 无效或已过期'))
    } finally {
      setCookieBusy(false)
    }
  }

  const statusText =
    phase === 'loading'
      ? '正在生成登录二维码…'
      : phase === 'ready'
        ? '打开 B 站 App，扫一扫登录'
        : phase === 'scanned'
          ? syncing
            ? '已确认，正在同步登录凭证…'
            : '已扫码，请在手机上确认'
          : phase === 'expired'
            ? '二维码已过期，请刷新'
            : phase === 'success'
              ? '登录成功，正在进入…'
              : '二维码获取失败'

  const StatusIcon =
    phase === 'loading'
      ? Loader2
      : phase === 'ready'
        ? ScanLine
        : phase === 'scanned'
          ? syncing
            ? Loader2
            : Smartphone
          : phase === 'expired'
            ? Clock3
            : phase === 'success'
              ? Check
              : AlertCircle

  return (
    <div className="login-screen">
      <div className="login-content">
        <section className="login-hero">
          <div className="login-brand">
            <Logo size={38} />
            <span>BiliM</span>
          </div>

          <h1 className="login-headline">
            让收藏夹，
            <br />
            <span className="accent">开始播放。</span>
          </h1>

          <p className="login-copy">
            登录 B 站账号，把收藏的视频变成你的私人唱片架。视频封面就是唱片封面，AI 字幕会跟着旋律，一句一句亮起来。
          </p>

          <ul className="login-features">
            <li className="login-feature">
              <ShieldCheck size={15} strokeWidth={1.9} />
              <span>只读访问收藏夹，不会修改或删除任何内容</span>
            </li>
            <li className="login-feature">
              <ScanLine size={15} strokeWidth={1.9} />
              <span>官方扫码登录，凭证经系统加密后仅存本机</span>
            </li>
            <li className="login-feature">
              <Sparkles size={15} strokeWidth={1.9} />
              <span>封面即唱片，AI 字幕自动同步成歌词</span>
            </li>
          </ul>

          <div className="login-vinyl" aria-hidden="true">
            <div className="login-vinyl-disc">
              <div className="login-vinyl-label">
                <span />
              </div>
            </div>
          </div>
        </section>

        <section className="login-card" aria-label="登录 BiliM">
          <div className="login-card-head">
            <div>
              <h2>扫码登录 B 站</h2>
              <p>使用手机 B 站客户端扫描下方二维码</p>
            </div>
            <span className="login-secure-pill">
              <LockKeyhole size={11} />
              本地加密
            </span>
          </div>

          {initialError ? (
            <div className="login-error-banner" role="alert">
              <AlertCircle size={14} />
              <span>{initialError}</span>
            </div>
          ) : null}

          <div className={`qr-frame ${phase === 'scanned' || phase === 'expired' ? 'is-dim' : ''}`}>
            {qr ? (
              <img src={qr.image} alt="B 站登录二维码" draggable={false} />
            ) : phase === 'loading' ? (
              <div className="qr-skeleton" />
            ) : (
              <div className="qr-empty">
                <ScanLine size={42} strokeWidth={1.3} />
              </div>
            )}

            {phase === 'scanned' ? (
              <div className="qr-overlay">
                <span className="qr-overlay-icon">
                  {syncing ? (
                    <Loader2 size={22} strokeWidth={1.8} className="spin-slow" />
                  ) : (
                    <Smartphone size={22} strokeWidth={1.8} />
                  )}
                </span>
                <strong>{syncing ? '已确认登录' : '扫码成功'}</strong>
                <small>{syncing ? '正在同步登录凭证…' : '请在手机上确认登录'}</small>
              </div>
            ) : null}

            {phase === 'expired' ? (
              <div className="qr-overlay">
                <strong>二维码已失效</strong>
                <button type="button" className="qr-overlay-btn" onClick={() => void generate()}>
                  <RefreshCw size={12} />
                  刷新二维码
                </button>
              </div>
            ) : null}

            {phase === 'success' ? (
              <div className="qr-overlay is-success">
                <Check size={30} strokeWidth={2.2} />
                <strong>登录成功</strong>
                <small>正在进入 BiliM…</small>
              </div>
            ) : null}

            {phase === 'error' ? (
              <div className="qr-overlay">
                <AlertCircle size={22} />
                <strong>获取二维码失败</strong>
                <button type="button" className="qr-overlay-btn" onClick={() => void generate()}>
                  <RefreshCw size={12} />
                  重试
                </button>
              </div>
            ) : null}
          </div>

          <div className={`qr-status ${phase === 'success' ? 'is-success' : ''}`}>
            <StatusIcon
              size={14}
              strokeWidth={2}
              className={
                phase === 'loading' || phase === 'success' || (phase === 'scanned' && syncing)
                  ? 'spin-slow'
                  : ''
              }
            />
            <span>{statusText}</span>
          </div>

          {error && phase !== 'error' ? (
            <div className="qr-error-text" role="status">
              {error}
            </div>
          ) : null}

          {phase === 'expired' || phase === 'error' ? (
            <button type="button" className="link-button login-refresh" onClick={() => void generate()}>
              <RefreshCw size={12} />
              重新生成二维码
            </button>
          ) : null}
          {phase === 'error' && error ? <div className="qr-error-text">{error}</div> : null}

          <div className="login-divider">
            <span>或</span>
          </div>

          <button
            type="button"
            className={`cookie-toggle ${cookieOpen ? 'is-open' : ''}`}
            onClick={() => setCookieOpen((previous) => !previous)}
            aria-expanded={cookieOpen}
          >
            <KeyRound size={14} />
            <span>使用 Cookie 登录</span>
            <ChevronDown size={14} className="cookie-chevron" />
          </button>

          <div className={`cookie-panel ${cookieOpen ? 'is-open' : ''}`}>
            <div className="cookie-panel-inner">
              <form onSubmit={submitCookie} className="cookie-form">
                <textarea
                  value={cookieText}
                  onChange={(event) => setCookieText(event.target.value)}
                  placeholder="粘贴包含 SESSDATA 的 Cookie，例如：SESSDATA=xxx; bili_jct=xxx"
                  spellCheck={false}
                  aria-label="Cookie"
                />
                <p className="cookie-help">
                  在浏览器登录 B 站后，从开发者工具里复制 Cookie。只填 SESSDATA 的值也可以。
                </p>
                {cookieError ? (
                  <div className="form-error" role="alert">
                    <AlertCircle size={12} />
                    {cookieError}
                  </div>
                ) : null}
                <button type="submit" className="primary-button cookie-submit" disabled={cookieBusy}>
                  {cookieBusy ? <Loader2 size={14} className="spin" /> : <KeyRound size={14} />}
                  {cookieBusy ? '正在验证…' : '连接账号'}
                </button>
              </form>
            </div>
          </div>

          <div className="login-footnote">
            <LockKeyhole size={11} />
            <span>凭证使用系统级加密保存在本机，不会上传到任何第三方</span>
          </div>
        </section>
      </div>
    </div>
  )
}
