'use strict'

const LOGIN_COOKIE_NAMES = ['SESSDATA', 'bili_jct', 'DedeUserID', 'DedeUserID__ckMd5', 'sid']

function parseSetCookie(header) {
  if (typeof header !== 'string' || !header) return null
  const parts = header.split(';')
  const first = parts.shift() || ''
  const index = first.indexOf('=')
  if (index <= 0) return null

  const name = first.slice(0, index).trim()
  const value = first.slice(index + 1).trim()
  if (!name) return null

  const cookie = {
    name,
    value,
    domain: '',
    path: '/',
    secure: false,
    httpOnly: false,
    expires: undefined,
    maxAge: undefined,
    sameSite: ''
  }

  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const eq = trimmed.indexOf('=')
    const key = (eq === -1 ? trimmed : trimmed.slice(0, eq)).trim().toLowerCase()
    const val = eq === -1 ? '' : trimmed.slice(eq + 1).trim()
    if (key === 'domain') cookie.domain = val
    else if (key === 'path') cookie.path = val || '/'
    else if (key === 'secure') cookie.secure = true
    else if (key === 'httponly') cookie.httpOnly = true
    else if (key === 'expires') {
      const time = Date.parse(val)
      if (!Number.isNaN(time)) cookie.expires = Math.floor(time / 1000)
    } else if (key === 'max-age') {
      const seconds = Number(val)
      if (Number.isFinite(seconds)) cookie.maxAge = seconds
    } else if (key === 'samesite') {
      cookie.sameSite = val.toLowerCase()
    }
  }

  return cookie
}

function parseSetCookieHeaders(list) {
  if (!Array.isArray(list)) return []
  const result = []
  for (const header of list) {
    const cookie = parseSetCookie(header)
    if (cookie) result.push(cookie)
  }
  return result
}

function pickLoginCookies(cookies) {
  const result = {}
  const list = Array.isArray(cookies) ? cookies : Object.entries(cookies || {}).map(([name, value]) => ({ name, value }))
  for (const cookie of list) {
    if (!cookie) continue
    if (LOGIN_COOKIE_NAMES.includes(cookie.name) && typeof cookie.value === 'string' && cookie.value) {
      result[cookie.name] = cookie.value
    }
  }
  return result
}

module.exports = {
  LOGIN_COOKIE_NAMES,
  parseSetCookie,
  parseSetCookieHeaders,
  pickLoginCookies
}
