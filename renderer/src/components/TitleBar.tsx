import { Minus, Square, X } from 'lucide-react'
import { Logo } from './Logo'

export function TitleBar({ brand = true }: { brand?: boolean }) {
  const win = typeof window !== 'undefined' ? window.bili?.window : undefined

  return (
    <header className="titlebar" onDoubleClick={() => win?.toggleMaximize()}>
      {brand ? (
        <div className="titlebar-brand">
          <Logo size={20} />
          <span className="titlebar-name" title="bili-fav-music-player">
            BFMP
          </span>
          <span className="titlebar-sub">收藏夹音乐</span>
        </div>
      ) : (
        <span className="titlebar-spacer" />
      )}

      <div className="window-controls" onDoubleClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="window-btn"
          onClick={() => win?.minimize()}
          title="最小化"
          aria-label="最小化窗口"
        >
          <Minus size={14} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          className="window-btn"
          onClick={() => win?.toggleMaximize()}
          title="最大化 / 还原"
          aria-label="最大化或还原窗口"
        >
          <Square size={11.5} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          className="window-btn close"
          onClick={() => win?.close()}
          title="关闭"
          aria-label="关闭窗口"
        >
          <X size={15} strokeWidth={1.8} />
        </button>
      </div>
    </header>
  )
}
