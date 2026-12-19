import {
  AlertCircle,
  BookOpen,
  Clapperboard,
  FolderHeart,
  Headphones,
  Heart,
  LogOut,
  MoonStar,
  Music2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star
} from 'lucide-react'
import { Avatar } from './Avatar'
import type { Folder, User } from '@/types'

const folderIcons = [Heart, MoonStar, Music2, Sparkles, BookOpen, Clapperboard, Headphones, Star]

interface SidebarProps {
  user: User
  demo: boolean
  folders: Folder[]
  foldersLoading: boolean
  foldersError: string
  activeFolderId: number | null
  onSelectFolder: (id: number) => void
  onRefreshFolders: () => void
  onOpenSettings: () => void
  onLogout: () => void
}

export function Sidebar({
  user,
  demo,
  folders,
  foldersLoading,
  foldersError,
  activeFolderId,
  onSelectFolder,
  onRefreshFolders,
  onOpenSettings,
  onLogout
}: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="收藏夹导航">
      <button type="button" className="sidebar-user" onClick={onOpenSettings} title="账号与设置">
        <Avatar src={user.face} name={user.name} size={38} />
        <span className="sidebar-user-text">
          <span className="sidebar-user-name">{user.name}</span>
          <span className="sidebar-user-meta">
            {user.level > 0 ? `LV${user.level}` : 'B 站用户'}
            {user.vip ? ' · 大会员' : ''}
            {demo ? ' · 演示模式' : ''}
          </span>
        </span>
        <Settings2 size={15} strokeWidth={1.8} className="sidebar-user-gear" />
      </button>

      <div className="sidebar-head">
        <span className="sidebar-head-label">
          我的收藏夹
          {folders.length > 0 ? <em>{folders.length}</em> : null}
        </span>
        <button
          type="button"
          className="sidebar-refresh"
          onClick={onRefreshFolders}
          disabled={foldersLoading}
          title="刷新收藏夹列表"
          aria-label="刷新收藏夹列表"
        >
          <RefreshCw size={13} strokeWidth={2} className={foldersLoading ? 'spin' : ''} />
        </button>
      </div>

      <div className="folder-list" role="list">
        {foldersLoading && folders.length === 0 ? (
          <div className="folder-skeletons" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((index) => (
              <div className="folder-skeleton" key={index}>
                <span className="skeleton folder-skeleton-icon" />
                <span className="skeleton folder-skeleton-bar" style={{ width: `${62 - index * 7}%` }} />
              </div>
            ))}
          </div>
        ) : null}

        {foldersError && folders.length === 0 ? (
          <div className="folder-error" role="alert">
            <AlertCircle size={16} strokeWidth={1.8} />
            <span>{foldersError}</span>
            <button type="button" className="folder-error-retry" onClick={onRefreshFolders}>
              重新加载
            </button>
          </div>
        ) : null}

        {!foldersLoading && !foldersError && folders.length === 0 ? (
          <div className="folder-empty">
            <FolderHeart size={18} strokeWidth={1.6} />
            <span>还没有收藏夹</span>
          </div>
        ) : null}

        {folders.map((folder, index) => {
          const Icon = folderIcons[index % folderIcons.length] || FolderHeart
          const active = folder.id === activeFolderId
          return (
            <button
              key={folder.id}
              type="button"
              role="listitem"
              className={`folder-item ${active ? 'is-active' : ''}`}
              onClick={() => onSelectFolder(folder.id)}
              aria-current={active ? 'true' : undefined}
              title={folder.title}
            >
              <Icon size={16} strokeWidth={1.9} className="folder-icon" />
              <span className="folder-title">{folder.title}</span>
              <span className="folder-count">{folder.count}</span>
            </button>
          )
        })}
      </div>

      <div className="sidebar-foot">
        <div className="sidebar-safety">
          <ShieldCheck size={14} strokeWidth={1.9} />
          <span>只读访问收藏夹，不会修改、删除或上传你的任何账号数据。</span>
        </div>
        <div className="sidebar-actions">
          <button type="button" className="sidebar-action" onClick={onOpenSettings}>
            <Settings2 size={13} strokeWidth={1.9} />
            设置
          </button>
          <button type="button" className="sidebar-action danger" onClick={onLogout}>
            <LogOut size={13} strokeWidth={1.9} />
            退出
          </button>
        </div>
      </div>
    </aside>
  )
}
