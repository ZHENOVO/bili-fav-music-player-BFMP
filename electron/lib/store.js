'use strict'

const { app, safeStorage } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const CONFIG_FILE = 'bfmp.json'
const LEGACY_DIR = 'BiliM'
const LEGACY_FILE = 'bilim.json'

const DEFAULT_SETTINGS = {
  quality: 'high',
  theme: 'dark',
  lyricSize: 'standard',
  lyricMotion: 'full'
}

const SETTING_VALUES = {
  quality: ['high', 'medium', 'low'],
  theme: ['dark', 'light', 'system'],
  lyricSize: ['compact', 'standard', 'large'],
  lyricMotion: ['full', 'subtle', 'off']
}

let cache = null
let configPath = null

function migrateLegacyConfig() {
  try {
    const legacyPath = path.join(app.getPath('appData'), LEGACY_DIR, LEGACY_FILE)
    if (!fs.existsSync(legacyPath)) return false
    fs.mkdirSync(path.dirname(configPath), { recursive: true })
    fs.copyFileSync(legacyPath, configPath)
    return true
  } catch (error) {
    console.error('[store] failed to migrate legacy config', error)
    return false
  }
}

function init() {
  if (cache) return
  const userData = app.getPath('userData')
  configPath = path.join(userData, CONFIG_FILE)
  if (!fs.existsSync(configPath)) {
    fs.mkdirSync(userData, { recursive: true })
    migrateLegacyConfig()
  }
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

function sanitizeSettings(input) {
  const source = input && typeof input === 'object' ? input : {}
  const next = { ...DEFAULT_SETTINGS }
  for (const [key, allowed] of Object.entries(SETTING_VALUES)) {
    if (allowed.includes(source[key])) next[key] = source[key]
  }
  return next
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
  return sanitizeSettings({ ...DEFAULT_SETTINGS, ...(cache.settings || {}) })
}

function setSettings(patch) {
  init()
  const current = getSettings()
  const next = { ...current }
  if (patch && typeof patch === 'object') {
    for (const [key, allowed] of Object.entries(SETTING_VALUES)) {
      if (patch[key] !== undefined && allowed.includes(patch[key])) next[key] = patch[key]
    }
  }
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
  DEFAULT_SETTINGS,
  SETTING_VALUES,
  getCookies,
  saveCookies,
  getSettings,
  setSettings,
  getWindowState,
  setWindowState
}
