import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BootScreen } from './components/BootScreen'
import { LoginScreen } from './components/LoginScreen'
import { TitleBar } from './components/TitleBar'
import { Workspace, type InitialView } from './components/Workspace'
import { backend, errorMessage, isAuthError, unwrap } from './lib/api'
import { usePlayer } from './state/PlayerContext'
import { useToast } from './state/ToastContext'
import type { User } from './types'

type Phase = 'boot' | 'login' | 'ready'

interface HashView extends InitialView {
  login: boolean
}

function readHashView(): HashView {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  return {
    login: hash === 'login',
    nowPlaying: hash === 'nowplaying',
    settings: hash === 'settings'
  }
}

export default function App() {
  const initialView = useRef<HashView>(readHashView()).current
  const [phase, setPhase] = useState<Phase>(() => (initialView.login ? 'login' : 'boot'))
  const [user, setUser] = useState<User | null>(null)
  const [loginError, setLoginError] = useState('')
  const player = usePlayer()
  const toast = useToast()

  const phaseRef = useRef<Phase>(phase)
  const stopRef = useRef(player.stop)
  const toastRef = useRef(toast)
  phaseRef.current = phase
  stopRef.current = player.stop
  toastRef.current = toast

  useEffect(() => {
    if (initialView.login) return
    let cancelled = false
    void (async () => {
      try {
        const me = await unwrap(backend.auth.me())
        if (cancelled) return
        if (me) {
          setUser(me)
          setPhase('ready')
        } else {
          setPhase('login')
        }
      } catch (error) {
        if (cancelled) return
        setLoginError(isAuthError(error) ? '' : errorMessage(error, '连接 B 站失败，请检查网络'))
        setPhase('login')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [initialView.login])

  useEffect(() => {
    const handleExpired = () => {
      if (phaseRef.current !== 'ready') return
      stopRef.current()
      setUser(null)
      setLoginError('')
      setPhase('login')
      toastRef.current.info('登录已过期', '请重新扫码登录，或粘贴新的 Cookie')
    }
    window.addEventListener('bilim:auth-expired', handleExpired)
    return () => window.removeEventListener('bilim:auth-expired', handleExpired)
  }, [])

  const handleLoginSuccess = useCallback((next: User) => {
    setUser(next)
    setLoginError('')
    setPhase('ready')
  }, [])

  const handleLogout = useCallback(async () => {
    try {
      await unwrap(backend.auth.logout())
    } catch {
      // ignore logout failures so the local session is still cleared
    }
    try {
      await unwrap(backend.app.clearCache())
    } catch {
      // ignore
    }
    stopRef.current()
    setUser(null)
    setLoginError('')
    setPhase('login')
    toastRef.current.success('已退出登录', '本机保存的登录凭证已清除')
  }, [])

  const showLogin = phase === 'login'
  const showWorkspace = phase === 'ready' && Boolean(user)

  return (
    <div className="app">
      <TitleBar brand={phase !== 'login'} />
      <div className="app-body">
        <AnimatePresence mode="wait" initial={false}>
          {phase === 'boot' ? (
            <motion.div
              key="boot"
              className="phase-wrap"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <BootScreen />
            </motion.div>
          ) : showLogin ? (
            <motion.div
              key="login"
              className="phase-wrap"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
            >
              <LoginScreen onSuccess={handleLoginSuccess} initialError={loginError} />
            </motion.div>
          ) : showWorkspace && user ? (
            <motion.div
              key="workspace"
              className="phase-wrap"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
            >
              <Workspace
                user={user}
                initialView={{ nowPlaying: initialView.nowPlaying, settings: initialView.settings }}
                onLogout={() => void handleLogout()}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}
