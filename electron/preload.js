'use strict'

const { contextBridge, ipcRenderer } = require('electron')

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args)
const captureThemeArg = process.argv.find((arg) => arg.startsWith('--bfmp-capture-theme='))
const captureTheme = captureThemeArg
  ? captureThemeArg.slice('--bfmp-capture-theme='.length)
  : ''

contextBridge.exposeInMainWorld('bili', {
  env: {
    demo: process.argv.includes('--bfmp-demo'),
    captureTheme: ['dark', 'light', 'system'].includes(captureTheme) ? captureTheme : ''
  },
  auth: {
    me: () => invoke('auth:me'),
    qrGenerate: () => invoke('auth:qr-generate'),
    qrPoll: (key) => invoke('auth:qr-poll', key),
    onQrProgress: (callback) => {
      const listener = (_event, phase) => {
        try {
          callback(phase)
        } catch {
          // ignore renderer callback errors
        }
      }
      ipcRenderer.on('auth:qr-progress', listener)
      return () => ipcRenderer.removeListener('auth:qr-progress', listener)
    },
    cookieLogin: (raw) => invoke('auth:cookie-login', raw),
    logout: () => invoke('auth:logout')
  },
  favorites: {
    folders: (force) => invoke('fav:folders', Boolean(force)),
    resources: (mediaId, page, force) =>
      invoke('fav:resources', { mediaId, page, force: Boolean(force) })
  },
  player: {
    resolve: (bvid, force) => invoke('player:resolve', bvid, Boolean(force)),
    lyrics: (bvid) => invoke('player:lyrics', bvid)
  },
  settings: {
    get: () => invoke('settings:get'),
    set: (patch) => invoke('settings:set', patch)
  },
  app: {
    clearCache: () => invoke('app:clear-cache'),
    version: () => invoke('app:version'),
    license: () => invoke('app:license'),
    openExternal: (url) => invoke('app:open-external', url)
  },
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close')
  }
})
