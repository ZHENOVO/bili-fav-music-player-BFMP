import { Logo } from './Logo'

export function BootScreen({ message = '正在连接 B 站…' }: { message?: string }) {
  return (
    <div className="screen-center boot-screen">
      <div className="boot-inner">
        <Logo size={56} className="boot-logo" />
        <div className="boot-title">BFMP</div>
        <div className="boot-text">{message}</div>
      </div>
    </div>
  )
}
