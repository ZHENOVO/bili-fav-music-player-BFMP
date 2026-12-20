# BFMP · bili-fav-music-player

把 B 站收藏夹变成你的私人唱片架。一个面向桌面端的音乐播放器：读取你的 B 站账号收藏夹，把收藏里的视频变成可以循环播放的唱片——视频封面就是 CD 封套，AI 字幕同步滚动成歌词。

> 本项目只调用 B 站官方**只读**接口，不会点赞、投币、收藏、评论或修改你的账号数据。
>
> 作者：**不想醒大王** · [B 站个人空间](https://space.bilibili.com/3493129384626980)

---

## 功能

- **扫码登录**：使用 B 站官方护照扫码登录，同时提供手动粘贴 `SESSDATA` Cookie 的备选方式。
- **收藏夹即唱片架**：侧边栏读取账号下的全部收藏夹，切换文件夹、无限滚动加载更多。
- **视频封面当封套**：封面三级加载回退（裁切缩略图 → 原图 → 占位），圆形旋转黑胶唱片显示同一张封面。
- **AI 字幕歌词**：按需解析视频的 AI 字幕 / CC 字幕，拼成带时间轴的歌词并自动居中滚动；点击任意歌词即可跳转进度。
- **歌词动效**：当前句逐词上浮入场、粉色高亮底色与圆点光晕；可在设置中调整歌词字号（紧凑 / 标准 / 大号）与动效强度（完整 / 柔和 / 关闭），系统开启「减少动态效果」时自动降级。
- **沉浸式正在播放**：模糊封面氛围背景、封套 + 黑胶唱盘（播放时旋转、暂停即停）、进度拖拽、随机 / 列表循环 / 单曲循环、音量与静音。
- **播放队列**：播放全部、随机播放、上一首 / 下一首；当前播放曲目在网格中显示跳动均衡器标记。
- **深浅主题**：支持深色、浅色与跟随系统三种外观，切换立即生效并记住；同时支持自定义标题栏上的最小化 / 最大化 / 关闭按钮。
- **音质可选**：设置中可在高品质 / 标准 / 省流之间切换，自动在 DASH 音轨中挑选对应码率。
- **桌面体验**：无边框窗口、自定义标题栏、系统媒体控制（MediaSession）、空格键播放/暂停、`Esc` 关闭弹层；窗口尺寸与位置记忆。
- **凭证安全**：登录 Cookie 使用 Electron `safeStorage`（Windows 上为 DPAPI）加密后保存在本机用户目录，缓存可随时清理。
- **关于与许可**：设置内展示作者主页、版本信息与完整非商业许可协议。
- **非商业保护**：采用 PolyForm Noncommercial License 1.0.0，安装包启用 Electron Fuses 与 ASAR 完整性校验，生产构建禁用开发者工具。

## 技术栈

Electron 38 · Vite 7 · React 19 · TypeScript · Framer Motion · lucide-react · qrcode。渲染进程只通过 `contextBridge` 暴露的 `window.bili` 与主进程通信；所有 B 站请求在主进程完成（250ms 节流 + 内存缓存 + 去重），媒体与图片请求由主进程统一注入 `Referer`。

## 快速开始

需要 Node.js 20+（建议 22 或更新）与 npm。

```powershell
npm install
npm run dev        # 开发模式（真实 B 站接口，扫码登录）
npm run dev:demo   # 开发模式 + 演示数据（无需账号）
```

首次启动若 Electron 二进制下载较慢，可使用镜像：

```powershell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
npm install
```

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | Vite 开发服务器 + Electron（真实模式） |
| `npm run dev:demo` | 同上，但使用内置演示数据 |
| `npm run build` | 构建渲染进程到 `renderer/dist` |
| `npm start` | 构建后以生产模式启动 Electron |
| `npm run preview` | 直接启动 Electron（需已构建） |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run capture` | 演示模式下自动截图到 `screenshots/`（可加 `login` / `library` / `nowplaying` / `settings` 参数，含对应的浅色主题图） |
| `npm run dist` | 使用 electron-builder 生成 Windows 安装包到 `release/` |

也可以不登录直接体验演示模式：`npm run dev:demo`，或设置环境变量 `BFMP_DEMO=1` 后启动（对应 `electron . --bfmp-demo`）。

## 演示模式

演示模式不访问 B 站网络，内置 12 首虚构歌曲、5 个收藏夹、原创 AI 歌词与程序生成的抽象 SVG 封面，完整覆盖登录页、资料库、沉浸播放页和设置弹窗。

深链（Hash）便于直接打开某个界面或截图：

| Hash | 效果 |
| --- | --- |
| `#login` | 强制显示登录页 |
| `#nowplaying` | 自动播放收藏夹第 5 首并打开沉浸播放页 |
| `#settings` | 打开设置弹窗 |

截图脚本即利用这些 Hash 生成 `screenshots/` 下的深色 / 浅色界面图；截图模式使用系统临时目录中的独立临时配置，因此可通过 `BFMP_CAPTURE_THEME=light` 临时以浅色主题渲染，不会读取或改写用户配置与主题缓存。

## 打包与加固

```powershell
npm run dist
```

生成 `release/BFMP-Setup-1.1.0.exe`（NSIS，x64）。若下载 Electron 或 NSIS 资源缓慢，可设置：

```powershell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
```

应用图标位于 `build/icon.png`（512×512），由 `node scripts/make-icon.mjs` 用纯 Node 生成，可随时重新生成。

打包产物包含以下保护措施：

- **ASAR 封装**：源码与应用资源打入 `app.asar`。
- **Electron Fuses**：关闭 `RunAsNode`、`NODE_OPTIONS` 与命令行调试参数，开启 Cookie 加密、ASAR 完整性校验（`enableEmbeddedAsarIntegrityValidation`）并仅允许从 ASAR 加载应用（`onlyLoadAppFromAsar`）。
- **生产禁用 DevTools**：`app.isPackaged` 为真时不开启 `devTools`。
- **外部链接白名单**：仅允许 B 站相关域名与 PolyForm 许可页面在系统浏览器打开。

> 说明：Electron 客户端代码最终会在用户设备上运行，任何纯客户端加密或混淆都无法做到绝对不可破解。本项目的实际保护由**非商业许可协议**、**版权声明**、**安装包完整性校验**与上述加固共同构成；请勿将其用于商业目的。

## 配置与数据位置

- 配置文件：`%APPDATA%\BFMP\bfmp.json`
- 登录调试信息：`%APPDATA%\BFMP\login-debug.json`（仅记录步骤、状态码与 Cookie 名称，不含 Cookie / token 明文）
- 首次以新名称启动时，如果存在旧版 `%APPDATA%\BiliM\bilim.json`，会自动复制到新位置完成迁移；音量等本地偏好也会读取旧键作为回退。

## 安全与只读说明

- **只读接口**：只使用以下官方接口——扫码登录（`passport.bilibili.com` 二维码生成/轮询）、导航栏用户信息、收藏夹列表与收藏内容、视频信息与 `cid`、播放地址（WBI 签名 + DASH 音轨）、AI / CC 字幕。不调用任何写入类接口。扫码确认后若轮询响应未直接携带凭证，会按 B 站官方 Web 端流程在隐藏窗口中加载 `www.bilibili.com/correspond/0/...` 同步页并回传 `refresh_token` 换取登录 Cookie（加密参数由本地内置的官方开源 wasm 生成，不加载远程脚本）。
- **最小权限**：渲染进程开启 `contextIsolation` 与沙箱、关闭 `nodeIntegration`，CSP 仅允许 `self`、`data:` 与 B 站图片/媒体域名；外部链接仅允许白名单域名并用系统浏览器打开。
- **凭证加密**：Cookie 使用 `safeStorage.encryptString` 加密存储；系统不支持加密时退回本机混淆保存并在界面提示。退出登录会清除本地凭证与播放缓存。
- **请求克制**：B 站接口请求在主进程统一节流到 250ms 间隔，列表分页加载，音轨与歌词仅在播放需要时按需解析并缓存，避免频繁请求。
- **字幕来源**：优先读取视频的 AI 字幕，其次人工 CC 字幕；没有字幕时界面会明确说明，不会伪造歌词。

## 目录结构

```
electron/
  main.js            无边框窗口、单实例、IPC、主题同步、Referer 注入、截图模式
  preload.js         contextBridge 暴露 window.bili
  lib/bili.js        B 站接口封装（登录、收藏夹、音轨、歌词、WBI、节流缓存）
  lib/qr-sync.js     扫码确认后的官方 correspond 凭证同步（隐藏窗口）
  lib/wasm-encrypt.js / vendor/  本地 wasm 加密（生成 correspond 页面参数）
  lib/cookies.js     Set-Cookie 解析与登录 Cookie 提取
  lib/store.js       safeStorage 加密配置存储、设置校验与旧版配置迁移
  lib/errors.js      统一错误码与中文提示
renderer/
  index.html         页面外壳与首屏主题预设
  src/
    App.tsx          启动 / 登录 / 工作区切换、Hash 深链、认证过期处理
    state/           SettingsContext（主题与偏好）、PlayerContext（队列与音频）、ToastContext
    components/      Sidebar、Library、PlayerBar、NowPlaying、SettingsModal 等
    lib/             api.ts、demo.ts、format.ts
    styles.css       全部样式、深色 / 浅色主题变量与歌词动效
scripts/
  dev.mjs            开发启动器
  capture.mjs        演示模式截图（深色 + 浅色）
  make-icon.mjs      生成应用图标
build/icon.png       应用图标
screenshots/         界面截图
LICENSE              PolyForm Noncommercial License 1.0.0
```

## 常见问题

- **没有 AI 字幕？** 部分视频未开放字幕或需要登录态，界面会显示无字幕状态；普通视频仍可正常播放。
- **音轨解析失败或过期？** B 站音频直链带时效，播放器会在失效时自动重新解析并恢复进度；若提示登录过期，重新扫码即可。
- **登录页二维码加载失败？** 检查网络后点击「刷新二维码」，或改用 Cookie 登录。
- **扫码确认后仍提示未获取到凭证？** 应用会自动尝试官方同步流程；若仍失败，请把 `%APPDATA%\BFMP\login-debug.json` 反馈给开发者（其中只记录接口步骤、状态码与 Cookie 名称，不含 Cookie / token 明文）。
- **浅色主题下某些组件看不清？** 请切换到浅色主题后截图反馈；可在设置 → 外观主题中切回深色或跟随系统。
- **从旧版 BiliM 升级后设置丢了？** 新版首次启动会自动迁移旧配置；若旧目录不存在则使用默认配置。

## 许可协议

本项目采用 [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) 授权，完整条款见根目录 [`LICENSE`](./LICENSE)。

- **允许**：个人学习、研究、自用、非营利项目及 hobby 创作；可修改与分享，但须保留作者署名、版权声明与完整许可文本。
- **禁止**：任何商业用途，包括出售、出租、付费服务、广告变现、企业内部经营使用，或将本项目整合进商业产品。
- **商业授权**：如需商业使用，请先联系作者「不想醒大王」取得书面授权。

Copyright © 2026 不想醒大王 · BFMP / bili-fav-music-player. All rights reserved.

**本项目与哔哩哔哩官方无关**，仅用于个人学习与自用；界面中出现的音乐、封面与字幕版权归原作者及 B 站所有。
