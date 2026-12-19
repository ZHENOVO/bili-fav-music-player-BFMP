'use strict'

const { app, safeStorage } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_SETTINGS = {
  quality: 'high'
}

let cache = null
let configPath = null

function init() {
  if (cache) return
  configPath = path.join(app.getPath('userData'), 'bilim.json')
  try {
    cache = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  } catch {
    cache = {}
  }
  if (!cache || typeof cache !== 'object') cache = {}
}

function persist() {
  init()
  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true })
    fs.writeFileSync(configPath, JSON.stringify(cache, null, 2), { mode: 0o600 })
  } catch (error) {
    console.error('[store] failed to persist config', error)
  }
}

function encrypt(value) {
  if (safeStorage.isEncryptionAvailable()) {
    return {
      enc: true,
      data: safeStorage.encryptString(value).toString('base64')
    }
  }
  return {
    enc: false,
    data: Buffer.from(value, 'utf8').toString('base64')
  }
}

function decrypt(payload) {
  if (!payload || typeof payload.data !== 'string') return ''
  const buffer = Buffer.from(payload.data, 'base64')
  if (payload.enc) {
    try {
      return safeStorage.decryptString(buffer)
    } catch {
      return ''
    }
  }
  return buffer.toString('utf8')
}

function getCookies() {
  init()
  try {
    return JSON.parse(decrypt(cache.cookies) || '{}')
  } catch {
    return {}
  }
}

function saveCookies(cookies) {
  init()
  const entries = Object.entries(cookies || {}).filter(
    ([, value]) => typeof value === 'string' && value.length > 0
  )
  if (entries.length === 0) {
    delete cache.cookies
  } else {
    cache.cookies = encrypt(JSON.stringify(Object.fromEntries(entries)))
  }
  persist()
}

function getSettings() {
  init()
  return { ...DEFAULT_SETTINGS, ...(cache.settings || {}) }
}

function setSettings(patch) {
  init()
  const next = { ...getSettings(), ...(patch || {}) }
  if (!['high', 'medium', 'low'].includes(next.quality)) next.quality = 'high'
  cache.settings = next
  persist()
  return next
}

function getWindowState() {
  init()
  return cache.windowState || null
}

function setWindowState(state) {
  init()
  cache.windowState = state
  persist()
}

module.exports = {
  getCookies,
  saveCookies,
  getSettings,
  setSettings,
  getWindowState,
  setWindowState
}
