'use strict'

const { app, BrowserWindow, ipcMain, shell, session, nativeTheme, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const store = require('./lib/store')
const { BiliClient } = require('./lib/bili')
const { BiliError } = require('./lib/errors')
const { syncViaCorrespond } = require('./lib/qr-sync')

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL)
const demo = process.env.BFMP_DEMO === '1'
const capturePath = process.env.BFMP_CAPTURE ? path.resolve(process.env.BFMP_CAPTURE) : ''
const captureHash = process.env.BFMP_CAPTURE_HASH || ''
const captureTheme = ['dark', 'light', 'system'].includes(process.env.BFMP_CAPTURE_THEME || '')
  ? process.env.BFMP_CAPTURE_THEME
  : ''

// Screenshot runs use a throwaway profile so they never touch the user's config, cache or theme.
const captureProfile = capturePath ? path.join(os.tmpdir(), 'bfmp-capture-profile') : ''
if (captureProfile) {
  try {
    fs.rmSync(captureProfile, { recursive: true, force: true })
    fs.mkdirSync(captureProfile, { recursive: true })
    fs.writeFileSync(path.join(captureProfile, 'bfmp.json'), '{}')
  } catch (error) {
    console.error('[capture] failed to prepare temporary profile', error)
  }
  app.setPath('userData', captureProfile)
}

const APP_NAME = 'BFMP'
const APP_ID = 'com.bfmp.player'
const THEME_BACKGROUND = { dark: '#08080b', light: '#f7f5f8' }

let mainWindow = null
let client = null

app.setName(APP_NAME)
app.setAppUserModelId(APP_ID)

const hasLock = app.requestSingleInstanceLock()
if (!hasLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(bootstrap)
  app.on('window-all-closed', () => app.quit())
}

function debugFilePath() {
  return path.join(app.getPath('userData'), 'login-debug.json')
}

function resetLoginDebug() {
  try {
    fs.writeFileSync(
      debugFilePath(),
      JSON.stringify({ startedAt: new Date().toISOString(), events: [] }, null, 2)
    )
  } catch (error) {
    console.error('[login-debug]', error)
  }
}

function loginDebug(event, data = {}) {
  try {
    const file = debugFilePath()
    let doc = null
    try {
      doc = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      doc = null
    }
    if (!doc || !Array.isArray(doc.events)) doc = { events: [] }
    doc.updatedAt = new Date().toISOString()
    doc.events.push({ at: new Date().toISOString(), event, ...sanitizeDebugData(data) })
    if (doc.events.length > 120) doc.events = doc.events.slice(-120)
    fs.writeFileSync(file, JSON.stringify(doc, null, 2))
  } catch (error) {
    console.error('[login-debug]', error)
  }
}

function sanitizeDebugData(data) {
  if (!data || typeof data !== 'object') return {}
  const out = {}
  for (const [key, value] of Object.entries(data)) {
    if (/token|sessdata|cookie(value)?$/i.test(key) && typeof value === 'string') {
      out[key] = `<len:${value.length}>`
    } else if (typeof value === 'string') {
      out[key] = value.length > 240 ? `${value.slice(0, 240)}…` : value
    } else if (Array.isArray(value)) {
      out[key] = value.slice(0, 40).map((item) => {
        if (typeof item === 'string') return item.length > 160 ? `${item.slice(0, 160)}…` : item
        if (item && typeof item === 'object') return sanitizeDebugData(item)
        return item
      })
    } else if (value && typeof value === 'object') {
      out[key] = sanitizeDebugData(value)
    } else {
      out[key] = value
    }
  }
  return out
}

function applyTheme(theme) {
  const source = theme === 'light' || theme === 'system' ? theme : 'dark'
  nativeTheme.themeSource = source
  if (mainWindow && !mainWindow.isDestroyed()) {
    const resolved =
      source === 'system' ? (nativeTheme.shouldUseDarkColors ? 'dark' : 'light') : source
    mainWindow.setBackgroundColor(THEME_BACKGROUND[resolved])
  }
}

function bootstrap() {
  Menu.setApplicationMenu(null)
  applyTheme(captureTheme || store.getSettings().theme)
  nativeTheme.on('updated', () => {
    const activeTheme = captureTheme || store.getSettings().theme
    if (activeTheme === 'system') applyTheme('system')
  })

  client = new BiliClient({
    loadCookies: store.getCookies,
    saveCookies: store.saveCookies,
    getSettings: store.getSettings,
    completeQrLogin: (payload) =>
      syncViaCorrespond({
        ...payload,
        session: session.defaultSession,
        log: loginDebug
      }),
    debug: loginDebug
  })

  installMediaHeaders(session.defaultSession)
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false)
  })

  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

function installMediaHeaders(defaultSession) {
  const cdnPattern =
    /(bilivideo\.(com|cn)|hdslb\.com|biliimg\.com|akamaized\.net|mountaintoys\.cn)/i

  defaultSession.webRequest.onBeforeSendHeaders({ urls: ['<all_urls>'] }, (details, callback) => {
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(details.url)
    const shouldAdd =
      !isLocal &&
      (details.resourceType === 'media' ||
        details.resourceType === 'image' ||
        cdnPattern.test(details.url))

    if (shouldAdd) {
      details.requestHeaders.Referer = 'https://www.bilibili.com/'
    }
    callback({ requestHeaders: details.requestHeaders })
  })
}

function createWindow() {
  const state = store.getWindowState() || {}
  const settings = store.getSettings()
  const activeTheme = captureTheme || settings.theme
  const dark =
    activeTheme === 'dark' || (activeTheme === 'system' && nativeTheme.shouldUseDarkColors)
  const width = capturePath ? 1440 : state.width || 1320
  const height = capturePath ? 900 : state.height || 860

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1040,
    minHeight: 700,
    show: false,
    frame: false,
    backgroundColor: dark ? THEME_BACKGROUND.dark : THEME_BACKGROUND.light,
    roundedCorners: true,
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
      additionalArguments: [
        ...(demo ? ['--bfmp-demo'] : []),
        ...(captureTheme ? [`--bfmp-capture-theme=${captureTheme}`] : [])
      ]
    }
  })

  mainWindow.setMenuBarVisibility(false)

  if (state.maximized && !capturePath) {
    mainWindow.maximize()
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('close', () => {
    if (!mainWindow || capturePath) return
    const bounds = mainWindow.getBounds()
    store.setWindowState({
      width: bounds.width,
      height: bounds.height,
      maximized: mainWindow.isMaximized()
    })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openSafeExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow?.webContents.getURL() || ''
    if (url !== current) {
      event.preventDefault()
      openSafeExternal(url)
    }
  })

  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })

  const hash = captureHash || ''
  if (isDev) {
    const target = new URL(process.env.VITE_DEV_SERVER_URL)
    if (hash) target.hash = hash
    mainWindow.loadURL(target.toString())
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/dist/index.html'), hash ? { hash } : undefined)
  }

  if (capturePath) {
    const captureReady = {
      login: "Boolean(document.querySelector('.login-card'))",
      nowplaying: "Boolean(document.querySelector('.now-playing') && document.querySelector('.lyric-line'))",
      settings: "Boolean(document.querySelector('.settings-panel') && document.querySelector('.settings-version'))"
    }[String(captureHash || '').toLowerCase()]
    const readyExpr =
      captureReady ||
      "document.querySelectorAll('.video-card').length > 0 && !document.querySelector('.skeleton-card')"
    mainWindow.webContents.once('did-finish-load', () => {
      const delay = Number(process.env.BFMP_CAPTURE_DELAY || 3400)
      setTimeout(async () => {
        try {
          const isReady = () =>
            mainWindow.webContents.executeJavaScript(readyExpr, true).catch(() => true)
          let ready = await isReady()
          // Slow cold starts can still be loading when the base delay elapses.
          const deadline = Date.now() + 12000
          while (!ready && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, 150))
            ready = await isReady()
          }
          if (!ready) console.error('[capture] readiness check timed out, capturing anyway')
          const image = await mainWindow.webContents.capturePage()
          fs.mkdirSync(path.dirname(capturePath), { recursive: true })
          fs.writeFileSync(capturePath, image.toPNG())
          console.log(`[capture] saved ${capturePath}`)
        } catch (error) {
          console.error('[capture] failed', error)
        }
        app.exit(0)
      }, delay)
    })
  }
}

function openSafeExternal(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return
    const host = parsed.hostname.toLowerCase()
    const allowed =
      host === 'bilibili.com' ||
      host.endsWith('.bilibili.com') ||
      host === 'b23.tv' ||
      host.endsWith('.b23.tv') ||
      host === 'polyformproject.org'
    if (!allowed) return
    shell.openExternal(parsed.toString())
  } catch {
    // ignore malformed URLs
  }
}

function registerIpc() {
  const handle = (channel, handler) => {
    ipcMain.handle(channel, async (_event, ...args) => {
      try {
        return { ok: true, data: await handler(...args) }
      } catch (error) {
        const known = error instanceof BiliError
        if (!known) console.error(`[ipc:${channel}]`, error)
        return {
          ok: false,
          error: {
            code: known ? error.code : 'UNKNOWN',
            message: known ? error.message : '操作失败了，请稍后再试',
            auth: known ? Boolean(error.auth) : false
          }
        }
      }
    })
  }

  handle('auth:me', async () => {
    if (!client.hasSession()) return null
    return client.me()
  })
  handle('auth:qr-generate', async () => {
    resetLoginDebug()
    const qr = await client.loginQrGenerate()
    loginDebug('qr-generate', { hasUrl: Boolean(qr?.url), hasKey: Boolean(qr?.key) })
    return qr
  })
  handle('auth:qr-poll', (key) =>
    client.loginQrPoll(key, (phase) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('auth:qr-progress', phase)
      }
    })
  )
  handle('auth:cookie-login', (raw) => client.cookieLogin(raw))
  handle('auth:logout', () => client.logout())

  handle('fav:folders', (force) => client.getFolders(Boolean(force)))
  handle('fav:resources', (payload) =>
    client.getResources(payload?.mediaId, payload?.page, Boolean(payload?.force))
  )

  handle('player:resolve', (bvid, force) => client.resolveAudio(bvid, Boolean(force)))
  handle('player:lyrics', (bvid) => client.getLyrics(bvid))

  handle('settings:get', () => {
    const current = store.getSettings()
    return captureTheme ? { ...current, theme: captureTheme } : current
  })
  handle('settings:set', (patch) => {
    const saved = store.setSettings(patch || {})
    applyTheme(saved.theme)
    return saved
  })

  handle('app:clear-cache', () => {
    client.clearCaches()
    return true
  })
  handle('app:version', () => app.getVersion())
  handle('app:license', () => fs.readFileSync(path.join(__dirname, '..', 'LICENSE'), 'utf8'))
  handle('app:open-external', (url) => {
    openSafeExternal(url)
    return true
  })

  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.on('window:close', () => mainWindow?.close())
}
