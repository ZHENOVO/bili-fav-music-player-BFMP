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
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

type Tone = 'error' | 'info' | 'success'

interface ToastItem {
  id: number
  tone: Tone
  title: string
  message?: string
}

interface ToastApi {
  error: (title: string, message?: string) => void
  info: (title: string, message?: string) => void
  success: (title: string, message?: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const icons = {
  error: AlertCircle,
  info: Info,
  success: CheckCircle2
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef(new Map<number, number>())
  const counter = useRef(0)
  const reduceMotion = useReducedMotion()

  const remove = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
    setToasts((previous) => previous.filter((toast) => toast.id !== id))
  }, [])

  const push = useCallback(
    (tone: Tone, title: string, message?: string) => {
      counter.current += 1
      const id = counter.current
      setToasts((previous) => [...previous.slice(-3), { id, tone, title, message }])
      const timer = window.setTimeout(() => remove(id), 4500)
      timers.current.set(id, timer)
    },
    [remove]
  )

  useEffect(() => {
    const currentTimers = timers.current
    return () => {
      for (const timer of currentTimers.values()) window.clearTimeout(timer)
      currentTimers.clear()
    }
  }, [])

  const value = useMemo<ToastApi>(
    () => ({
      error: (title, message) => push('error', title, message),
      info: (title, message) => push('info', title, message),
      success: (title, message) => push('success', title, message)
    }),
    [push]
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" role="region" aria-label="通知" aria-live="polite">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const Icon = icons[toast.tone]
            return (
              <motion.div
                key={toast.id}
                layout={false}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
                animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.99 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                className={`toast toast-${toast.tone}`}
              >
                <span className="toast-icon">
                  <Icon size={16} strokeWidth={1.9} />
                </span>
                <div className="toast-body">
                  <div className="toast-title">{toast.title}</div>
                  {toast.message ? <div className="toast-message">{toast.message}</div> : null}
                </div>
                <button
                  className="toast-close"
                  onClick={() => remove(toast.id)}
                  aria-label="关闭通知"
                  type="button"
                >
                  <X size={13} />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast 必须在 ToastProvider 内使用')
  return context
}
