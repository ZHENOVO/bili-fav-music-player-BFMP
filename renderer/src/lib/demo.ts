import licenseText from '../../../LICENSE?raw'
import type { ApiResult, Folder, Lyrics, Media, Settings, User } from '@/types'

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data })

const palettes: Array<[string, string, string]> = [
  ['#fb7299', '#5b21b6', '#ffd1df'],
  ['#0ea5e9', '#111a3a', '#a5e8ff'],
  ['#f59e0b', '#4a1d05', '#ffe0a3'],
  ['#10b981', '#052e26', '#a7f3d0'],
  ['#e879f9', '#3b0764', '#f5d0fe'],
  ['#38bdf8', '#0b1220', '#bae6fd'],
  ['#fb7185', '#701a2e', '#fecdd3'],
  ['#a3e635', '#28350a', '#ecfccb'],
  ['#94a3b8', '#111827', '#e2e8f0'],
  ['#c084fc', '#2e1065', '#e9d5ff'],
  ['#fb923c', '#4a1504', '#fed7aa'],
  ['#22d3ee', '#083344', '#cffafe']
]

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function makeCover(index: number, title: string, artist: string): string {
  const [from, to, accent] = palettes[index % palettes.length]
  const number = String(index + 1).padStart(2, '0')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="${from}"/>
        <stop offset="1" stop-color="${to}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop stop-color="rgba(255,255,255,.18)"/>
        <stop offset="1" stop-color="rgba(255,255,255,0)"/>
      </radialGradient>
    </defs>
    <rect width="480" height="480" fill="url(#g)"/>
    <circle cx="392" cy="82" r="176" fill="rgba(255,255,255,.08)"/>
    <circle cx="62" cy="430" r="190" fill="rgba(0,0,0,.20)"/>
    <circle cx="240" cy="230" r="122" fill="url(#glow)"/>
    <g fill="none" stroke="rgba(255,255,255,.15)" stroke-width="1">
      <circle cx="240" cy="230" r="106"/>
      <circle cx="240" cy="230" r="84"/>
      <circle cx="240" cy="230" r="62"/>
      <circle cx="240" cy="230" r="40"/>
    </g>
    <circle cx="240" cy="230" r="10" fill="rgba(255,255,255,.82)"/>
    <text x="28" y="46" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="12" letter-spacing="3" fill="rgba(255,255,255,.62)">BFMP SESSIONS</text>
    <text x="452" y="46" text-anchor="end" font-family="Segoe UI, sans-serif" font-size="12" letter-spacing="2" fill="rgba(255,255,255,.4)">${number}</text>
    <rect x="28" y="398" width="38" height="2" rx="1" fill="${accent}" opacity=".8"/>
    <text x="28" y="432" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="25" font-weight="600" fill="rgba(255,255,255,.94)">${escapeXml(title)}</text>
    <text x="28" y="456" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="13" fill="rgba(255,255,255,.55)">${escapeXml(artist)}</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const trackSeeds: Array<[string, string, number]> = [
  ['夜行列车', '電波少年', 214],
  ['橘子汽水', '夏日信号', 196],
  ['雨落之前', '空白胶卷', 183],
  ['星际漫游', '合成器研究所', 241],
  ['蓝调时刻', 'Blue Hour', 205],
  ['风穿过麦田', '山野电台', 172],
  ['霓虹残响', '城市回声', 228],
  ['慢速日落', '胶片日记', 199],
  ['潮汐来信', '海边邮局', 187],
  ['白噪音花园', '森林录音机', 236],
  ['月光航线', '月面基地', 211],
  ['清晨六点', '早安俱乐部', 176]
]

export const demoItems: Media[] = trackSeeds.map(([title, upper, duration], index) => ({
  id: 9001 + index,
  bvid: `BVDEMO${String(index + 1).padStart(2, '0')}`,
  title,
  cover: makeCover(index, title, upper),
  duration,
  upper,
  upperMid: 700001 + index,
  face: '',
  intro: '',
  page: 1,
  attr: 0,
  play: 12000 + index * 8317,
  favTime: Date.now() - index * 3600 * 1000
}))

const folderItemIds: Record<number, number[]> = {
  1001: demoItems.map((item) => item.id),
  1002: [0, 3, 6, 9, 4, 7, 1, 11].map((index) => demoItems[index].id),
  1003: [1, 6, 8, 10, 0, 5].map((index) => demoItems[index].id),
  1004: [3, 4, 9, 11, 7].map((index) => demoItems[index].id),
  1005: [10, 5, 8, 1].map((index) => demoItems[index].id)
}

const folderTitles: Record<number, string> = {
  1001: '默认收藏夹',
  1002: '深夜电台',
  1003: '华语流行',
  1004: '电子 / 合成器',
  1005: '学习 BGM'
}

export const demoFolders: Folder[] = Object.entries(folderItemIds).map(([id, items], index) => ({
  id: Number(id),
  title: folderTitles[Number(id)] || '收藏夹',
  count: items.length,
  attr: index === 0 ? 0 : index
}))

const avatarSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="a" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#fb7299"/>
      <stop offset="1" stop-color="#a78bfa"/>
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="80" fill="url(#a)"/>
  <circle cx="80" cy="80" r="52" fill="rgba(10,10,14,.28)"/>
  <text x="80" y="97" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="46" font-weight="600" fill="rgba(255,255,255,.92)">M</text>
</svg>`

export const demoUser: User = {
  mid: 700001,
  name: 'Mika',
  face: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(avatarSvg)}`,
  level: 6,
  vip: true
}

export const demoLyrics: Lyrics = {
  source: 'ai',
  label: '中文（自动生成）',
  lines: [
    { from: 0, to: 7, text: '城市把最后一盏灯关掉' },
    { from: 7, to: 13, text: '耳机里潮汐刚好醒来' },
    { from: 13, to: 20, text: '我沿着没有名字的街道' },
    { from: 20, to: 27, text: '把白天折进口袋' },
    { from: 27, to: 34, text: '风把霓虹吹成一片海' },
    { from: 34, to: 41, text: '你的频率穿过人山人海' },
    { from: 41, to: 48, text: '我在凌晨四点的站台' },
    { from: 48, to: 57, text: '等一班不会来的车' },
    { from: 57, to: 64, text: '如果声音也有形状' },
    { from: 64, to: 72, text: '它一定像今晚的月光' },
    { from: 72, to: 80, text: '落在你肩上 轻轻摇晃' },
    { from: 80, to: 90, text: '把沉默都照亮' },
    { from: 90, to: 98, text: '列车穿过沉睡的楼群' },
    { from: 98, to: 106, text: '每一扇窗都亮着梦境' },
    { from: 106, to: 114, text: '我把音量再调高一点' },
    { from: 114, to: 124, text: '让世界慢一些' },
    { from: 124, to: 132, text: '你说黑夜并不是终点' },
    { from: 132, to: 140, text: '只是白天忘了说再见' },
    { from: 140, to: 148, text: '我按下播放键的那一瞬间' },
    { from: 148, to: 160, text: '整座城市开始旋转' },
    { from: 160, to: 168, text: '如果声音也有重量' },
    { from: 168, to: 176, text: '它一定像今晚的海洋' },
    { from: 176, to: 184, text: '把我托起 又轻轻放下' },
    { from: 184, to: 194, text: '在黎明到来之前' },
    { from: 194, to: 202, text: '再听一遍' },
    { from: 202, to: 214, text: '再听一遍' }
  ]
}

const captureTheme =
  typeof window !== 'undefined' && window.bili?.env.captureTheme
    ? window.bili.env.captureTheme
    : ''
let demoSettings: Settings = {
  quality: 'high',
  theme:
    captureTheme === 'light' || captureTheme === 'system' || captureTheme === 'dark'
      ? captureTheme
      : 'dark',
  lyricSize: 'standard',
  lyricMotion: 'full'
}

export const demoBackend: NonNullable<Window['bili']> = {
  env: { demo: true, captureTheme },
  auth: {
    me: async () => {
      await delay(180)
      return ok(demoUser)
    },
    qrGenerate: async () => {
      await delay(150)
      return ok({ url: 'https://www.bilibili.com', key: 'demo' })
    },
    qrPoll: async () => {
      await delay(150)
      return ok({ status: 'waiting' })
    },
    cookieLogin: async () => {
      await delay(300)
      return ok(demoUser)
    },
    logout: async () => ok(undefined)
  },
  favorites: {
    folders: async () => {
      await delay(260)
      return ok(demoFolders)
    },
    resources: async (mediaId: number, page: number) => {
      await delay(340)
      const ids = folderItemIds[mediaId] || folderItemIds[1001]
      const items = ids
        .map((id) => demoItems.find((item) => item.id === id))
        .filter((item): item is Media => Boolean(item))
      if (page > 1) return ok({ items: [], hasMore: false, total: items.length })
      return ok({ items, hasMore: false, total: items.length })
    }
  },
  player: {
    resolve: async () => {
      await delay(180)
      return ok({
        url: '',
        backups: [],
        cid: 0,
        quality: '192K',
        mime: 'audio/mp4',
        duration: 214,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000
      })
    },
    lyrics: async () => {
      await delay(240)
      return ok(demoLyrics)
    }
  },
  settings: {
    get: async (): Promise<ApiResult<Settings>> => ok({ ...demoSettings }),
    set: async (patch: Partial<Settings>): Promise<ApiResult<Settings>> => {
      demoSettings = { ...demoSettings, ...patch }
      return ok({ ...demoSettings })
    }
  },
  app: {
    clearCache: async () => ok(true),
    version: async () => ok('1.0.0'),
    license: async () => ok(licenseText),
    openExternal: async () => ok(true)
  },
  window: {
    minimize: () => undefined,
    toggleMaximize: () => undefined,
    close: () => undefined
  }
}
