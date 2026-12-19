'use strict'

const { BrowserWindow, session: electronSession } = require('electron')
const { encryptSetToken } = require('./wasm-encrypt')
const { LOGIN_COOKIE_NAMES, parseSetCookieHeaders } = require('./cookies')

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const SITE_ORIGIN = 'https://www.bilibili.com'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function isBiliDomain(domain) {
  const host = String(domain || '').replace(/^\./, '').toLowerCase()
  return host === 'bilibili.com' || host.endsWith('.bilibili.com')
}

function safeUrl(raw) {
  try {
    const parsed = new URL(raw)
    const pathname = parsed.pathname.replace(
      /^(\/correspond\/\d+\/)([0-9a-f]{10})[0-9a-f]{16,}$/i,
      '$1$2…'
    )
    return `${parsed.origin}${pathname}`
  } catch {
    return String(raw || '').slice(0, 120)
  }
}

function toElectronCookie(cookie, fallbackHost = 'passport.bilibili.com') {
  const domain = cookie.domain || ''
  const host = (domain || fallbackHost).replace(/^\./, '')
  const path = cookie.path || '/'
  const details = {
    url: `https://${host}/`,
    name: cookie.name,
    value: cookie.value,
    path,
    secure: Boolean(cookie.secure),
    httpOnly: Boolean(cookie.httpOnly)
  }
  if (domain) details.domain = domain

  let expirationDate
  if (cookie.maxAge !== undefined) {
    expirationDate = Math.floor(Date.now() / 1000) + Number(cookie.maxAge)
  } else if (cookie.expires !== undefined) {
    expirationDate = Number(cookie.expires)
  }
  if (expirationDate && expirationDate > 0) details.expirationDate = expirationDate

  if (cookie.sameSite === 'strict') details.sameSite = 'strict'
  else if (cookie.sameSite === 'lax') details.sameSite = 'lax'
  else if (cookie.sameSite === 'none' && details.secure) details.sameSite = 'no_restriction'
  return details
}

async function readBiliCookies(ses) {
  let all = []
  try {
    all = await ses.cookies.get({})
  } catch {
    return []
  }
  return all.filter((cookie) => isBiliDomain(cookie.domain))
}

async function clearBiliSessionCookies(ses) {
  const existing = await readBiliCookies(ses)
  for (const cookie of existing) {
    try {
      const host = (cookie.domain || '').replace(/^\./, '')
      const path = cookie.path || '/'
      await ses.cookies.remove(`https://${host}${path}`, cookie.name)
    } catch {
      // ignore individual cookie cleanup failures
    }
  }
}

function pickSessionLoginCookies(sessionCookies) {
  // .bilibili.com 域 Cookie 优先于子域 host-only Cookie
  const sorted = [...sessionCookies].sort((a, b) => {
    const aDot = String(a.domain || '').startsWith('.') ? 0 : 1
    const bDot = String(b.domain || '').startsWith('.') ? 0 : 1
    return aDot - bDot
  })
  const result = {}
  for (const cookie of sorted) {
    if (LOGIN_COOKIE_NAMES.includes(cookie.name) && cookie.value && !result[cookie.name]) {
      result[cookie.name] = cookie.value
    }
  }
  return result
}

/**
 * 新版扫码登录在 poll 成功后会返回 refresh_token 与 timestamp。
 * 官方 Web 端的做法是加载 https://www.bilibili.com/correspond/0/<encrypt("set_" + timestamp)>，
 * 并向该页面 postMessage({ longToken: refresh_token })，由页面完成凭证下发。
 * 这里用隐藏窗口按同样方式执行官方页面逻辑，再从会话中取回登录 Cookie。
 */
async function syncViaCorrespond({
  refreshToken,
  timestamp,
  setCookies = [],
  seedCookies = {},
  session: providedSession,
  log,
  timeoutMs = 18000
} = {}) {
  const events = []
  const logEvent = (event, data = {}) => {
    events.push({ event, ...data })
    try {
      log?.(event, data)
    } catch {
      // ignore logging failures
    }
  }

  if (!refreshToken || !Number(timestamp)) {
    logEvent('sync:skip', { reason: 'missing refresh_token or timestamp' })
    return null
  }

  let encrypted
  try {
    encrypted = await encryptSetToken(Number(timestamp))
  } catch (error) {
    logEvent('sync:encrypt-error', { message: String(error?.message || error).slice(0, 200) })
    return null
  }

  const url = `${SITE_ORIGIN}/correspond/0/${encrypted}`
  const ses = providedSession || electronSession.defaultSession
  const startedAt = Date.now()
  let win = null
  let hookedSession = null

  try {
    logEvent('sync:start', { url: safeUrl(url), timestamp: Number(timestamp), tokenLength: encrypted.length })

    await clearBiliSessionCookies(ses)

    const parsedCookies = (Array.isArray(setCookies) ? setCookies : [])
      .map((item) => (typeof item === 'string' ? parseSetCookieHeaders([item])[0] : item))
      .filter(Boolean)
    let seeded = 0
    for (const cookie of parsedCookies) {
      if (!cookie?.name || !cookie.value) continue
      try {
        await ses.cookies.set(toElectronCookie(cookie))
        seeded += 1
      } catch (error) {
        logEvent('sync:seed-failed', { name: cookie.name, message: String(error?.message || error).slice(0, 120) })
      }
    }
    for (const [name, value] of Object.entries(seedCookies || {})) {
      if (!value || typeof value !== 'string') continue
      try {
        await ses.cookies.set(
          toElectronCookie({
            name,
            value,
            domain: '.bilibili.com',
            path: '/',
            secure: true,
            httpOnly: false
          })
        )
      } catch {
        // ignore optional seed failures
      }
    }
    logEvent('sync:seeded', {
      setCookieNames: parsedCookies.map((c) => c.name),
      seedCookieNames: Object.keys(seedCookies || {}),
      seeded
    })

    win = new BrowserWindow({
      show: false,
      skipTaskbar: true,
      width: 480,
      height: 360,
      backgroundColor: '#ffffff',
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
        backgroundThrottling: false
      }
    })
    win.setMenuBarVisibility(false)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    logEvent('sync:window-created')

    const netLog = new Map()
    const wcId = win.webContents.id
    try {
      ses.webRequest.onCompleted({ urls: ['*://*.bilibili.com/*'] }, (details) => {
        try {
          if (netLog.size >= 80) return
          if (details.webContentsId && details.webContentsId !== wcId) return
          netLog.set(details.id, {
            method: details.method || '',
            url: safeUrl(details.url),
            status: Number(details.statusCode || 0),
            resourceType: details.resourceType || ''
          })
        } catch {
          // ignore
        }
      })
      hookedSession = ses
      logEvent('sync:net-hooked')
    } catch {
      hookedSession = null
    }

    let navStatus = 0
    win.webContents.on('did-navigate', (_event, _navUrl, httpResponseCode) => {
      if (Number(httpResponseCode)) navStatus = Number(httpResponseCode)
    })

    let loaded = false
    try {
      await win.loadURL(url, { userAgent: CHROME_UA, httpReferrer: `${SITE_ORIGIN}/` })
      loaded = true
    } catch (error) {
      logEvent('sync:load-error', {
        message: String(error?.message || error).slice(0, 160),
        status: navStatus
      })
    }

    let posted = false
    if (loaded && (navStatus === 0 || navStatus < 400)) {
      const script = `new Promise((resolve) => {
        try {
          const frame = document.createElement('iframe');
          frame.style.display = 'none';
          frame.setAttribute('aria-hidden', 'true');
          frame.src = ${JSON.stringify(url)};
          let settled = false;
          const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
          frame.addEventListener('load', () => {
            try {
              if (frame.contentWindow) frame.contentWindow.postMessage({ longToken: ${JSON.stringify(String(refreshToken))} }, ${JSON.stringify(SITE_ORIGIN)});
              finish(true);
            } catch (error) { finish(false); }
          });
          frame.addEventListener('error', () => finish(false));
          window.setTimeout(() => finish(false), 12000);
          (document.body || document.documentElement).appendChild(frame);
        } catch (error) { resolve(false); }
      })`
      posted = await win.webContents
        .executeJavaScript(script, true)
        .then((value) => Boolean(value))
        .catch((error) => {
          logEvent('sync:inject-error', { message: String(error?.message || error).slice(0, 160) })
          return false
        })
    }
    logEvent('sync:page', { loaded, status: navStatus, posted })

    const loginCookies = {}
    if (posted) {
      const deadline = Date.now() + timeoutMs
      let sessFoundAt = 0
      while (Date.now() < deadline) {
        if (win.isDestroyed()) break
        const sessionCookies = await readBiliCookies(ses)
        const picked = pickSessionLoginCookies(sessionCookies)
        Object.assign(loginCookies, picked)
        if (picked.SESSDATA) {
          if (!sessFoundAt) sessFoundAt = Date.now()
          const complete = Boolean(picked.bili_jct && picked.DedeUserID)
          // SESSDATA 可能先到，其余凭证稍晚几十到几百毫秒到达，短暂等待补齐。
          if (complete || Date.now() - sessFoundAt >= 1500) break
        }
        await sleep(250)
      }
    }

    const sessionCookies = await readBiliCookies(ses)
    logEvent('sync:result', {
      success: Boolean(loginCookies.SESSDATA),
      elapsedMs: Date.now() - startedAt,
      cookieNames: sessionCookies.map((c) => c.name),
      pickedNames: Object.keys(loginCookies),
      pickedLengths: Object.fromEntries(
        Object.entries(loginCookies).map(([name, value]) => [name, String(value).length])
      ),
      network: [...netLog.values()].slice(0, 24)
    })

    return Object.keys(loginCookies).length ? { cookies: loginCookies } : null
  } finally {
    try {
      if (hookedSession) {
        try {
          hookedSession.webRequest.onCompleted(null)
        } catch {
          // ignore
        }
      }
      if (win && !win.isDestroyed()) {
        win.destroy()
      }
    } catch {
      // ignore window cleanup failures
    }
    try {
      await clearBiliSessionCookies(ses)
    } catch {
      // ignore session cleanup failures
    }
  }
}

module.exports = {
  syncViaCorrespond
}
