'use strict'

const crypto = require('node:crypto')
const { BiliError, authError, messageForCode } = require('./errors')
const { parseSetCookieHeaders } = require('./cookies')

const API = 'https://api.bilibili.com'
const PASSPORT = 'https://passport.bilibili.com'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29,
  28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25,
  54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52
]

const QUALITY_LABELS = {
  30216: '64K',
  30232: '132K',
  30280: '192K',
  30250: '杜比',
  30251: 'Hi-Res'
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function normalizeUrl(url) {
  if (!url) return ''
  let value = String(url).trim()
  if (value.startsWith('//')) value = `https:${value}`
  if (value.startsWith('http://')) value = `https://${value.slice(7)}`
  return value
}

function parseLoginUrl(url) {
  const result = {}
  const keys = ['SESSDATA', 'bili_jct', 'DedeUserID', 'DedeUserID__ckMd5', 'sid']
  for (const key of keys) {
    const match = new RegExp(`[?&]${key}=([^&]*)`).exec(url || '')
    if (match) result[key] = match[1]
  }
  return result
}

function sanitizeUrl(raw) {
  try {
    const parsed = new URL(String(raw || ''))
    return `${parsed.origin}${parsed.pathname}`
  } catch {
    return ''
  }
}

function pickLoginCookies(cookies) {
  const result = {}
  const keys = ['SESSDATA', 'bili_jct', 'DedeUserID', 'DedeUserID__ckMd5', 'sid']
  for (const key of keys) {
    if (typeof cookies?.[key] === 'string' && cookies[key]) result[key] = cookies[key]
  }
  return result
}

function parseCookieString(raw) {
  let input = String(raw || '').trim()
  if (!input) return {}
  input = input.replace(/^cookie\s*:\s*/i, '').trim()
  if (!input) return {}

  if (
    !input.includes(';') &&
    !/^(SESSDATA|bili_jct|DedeUserID|DedeUserID__ckMd5|buvid3|buvid4|sid)=/i.test(input)
  ) {
    return { SESSDATA: input }
  }

  const result = {}
  for (const part of input.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    const name = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (name && value) result[name] = value
  }
  return result
}

function mapMedia(media) {
  const upper = media?.upper || {}
  return {
    id: Number(media?.id || 0),
    bvid: String(media?.bvid || ''),
    title: String(media?.title || '未命名视频'),
    cover: normalizeUrl(media?.cover || ''),
    duration: Number(media?.duration || 0),
    upper: String(upper.name || ''),
    upperMid: Number(upper.mid || 0),
    face: normalizeUrl(upper.face || ''),
    intro: String(media?.intro || ''),
    page: Number(media?.page || 1),
    attr: Number(media?.attr || 0),
    play: Number(media?.cnt_info?.play || 0),
    favTime: Number(media?.fav_time || 0)
  }
}

function chooseSubtitle(list) {
  return (
    list.find((item) => /^ai-/.test(item?.lan || '')) ||
    list.find((item) => /自动生成/.test(item?.lan_doc || '')) ||
    list.find((item) => ['zh-CN', 'zh-Hans', 'zh'].includes(item?.lan)) ||
    list.find((item) => String(item?.lan || '').startsWith('zh')) ||
    list[0]
  )
}

function pickAudio(audioList, quality) {
  const order =
    quality === 'low'
      ? [30216, 30232, 30280]
      : quality === 'medium'
        ? [30232, 30216, 30280]
        : [30280, 30232, 30216]

  for (const id of order) {
    const found = audioList.find((item) => Number(item.id) === id)
    if (found) return found
  }

  const sorted = [...audioList].sort((a, b) => Number(b.bandwidth || 0) - Number(a.bandwidth || 0))
  return sorted.find((item) => ![30250, 30251].includes(Number(item.id))) || sorted[0]
}

class BiliClient {
  constructor({ loadCookies, saveCookies, getSettings, completeQrLogin, debug }) {
    this.loadCookies = loadCookies
    this.saveCookies = saveCookies
    this.getSettings = getSettings
    this.completeQrLogin = typeof completeQrLogin === 'function' ? completeQrLogin : null
    this.debug = typeof debug === 'function' ? debug : null
    this.cookies = loadCookies() || {}
    this._nextRequestAt = 0
    this._resetCaches()
  }

  _debug(event, data) {
    if (!this.debug) return
    try {
      this.debug(event, data)
    } catch {
      // ignore debug logging failures
    }
  }

  _resetCaches() {
    this._navCache = null
    this._wbiCache = null
    this._foldersCache = new Map()
    this._resourcesCache = new Map()
    this._cidCache = new Map()
    this._playurlCache = new Map()
    this._lyricsCache = new Map()
    this._inflight = new Map()
  }

  clearCaches() {
    this._resetCaches()
  }

  hasSession() {
    return Boolean(this.cookies.SESSDATA)
  }

  cookieHeader() {
    return Object.entries(this.cookies)
      .filter(([, value]) => typeof value === 'string' && value.length > 0)
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')
  }

  async _throttle() {
    const now = Date.now()
    const wait = Math.max(0, this._nextRequestAt - now)
    this._nextRequestAt = Math.max(now, this._nextRequestAt) + 250
    if (wait > 0) await sleep(wait)
  }

  async _fetchJson(url, options = {}) {
    const {
      cookie = true,
      referer = 'https://www.bilibili.com/',
      origin = '',
      timeout = 15000,
      throttle = true,
      withMeta = false
    } = options

    if (throttle) await this._throttle()

    const headers = {
      'User-Agent': USER_AGENT,
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      Referer: referer
    }
    if (origin) headers.Origin = origin
    if (cookie) {
      const cookieValue = this.cookieHeader()
      if (cookieValue) headers.Cookie = cookieValue
    }

    let response
    try {
      response = await fetch(url, {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeout)
      })
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new BiliError('TIMEOUT', '请求超时了，请检查网络后重试')
      }
      throw new BiliError('NETWORK', '网络连接失败，请检查网络或代理设置')
    }

    const text = await response.text()
    let json = null
    try {
      json = JSON.parse(text)
    } catch {
      json = null
    }

    if (!json) {
      if (!response.ok) {
        throw new BiliError(`HTTP_${response.status}`, `B 站请求失败（HTTP ${response.status}）`)
      }
      throw new BiliError('BAD_RESPONSE', 'B 站返回了无法识别的数据')
    }

    if (withMeta) {
      const setCookies =
        typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : []
      return { json, status: response.status, setCookies }
    }
    return json
  }

  async _getNavRaw(force = false) {
    if (!force && this._navCache && Date.now() < this._navCache.exp) {
      return this._navCache.json
    }
    const json = await this._fetchJson(`${API}/x/web-interface/nav`)
    this._navCache = { json, exp: Date.now() + 30 * 1000 }
    return json
  }

  async _getWbiKeys() {
    if (this._wbiCache && Date.now() < this._wbiCache.exp) return this._wbiCache
    const json = await this._getNavRaw()
    const imgUrl = json?.data?.wbi_img?.img_url || ''
    const subUrl = json?.data?.wbi_img?.sub_url || ''
    const imgKey = imgUrl.slice(imgUrl.lastIndexOf('/') + 1).split('.')[0]
    const subKey = subUrl.slice(subUrl.lastIndexOf('/') + 1).split('.')[0]
    if (!imgKey || !subKey) {
      throw new BiliError('WBI_UNAVAILABLE', '无法获取 B 站请求签名，请稍后重试')
    }
    this._wbiCache = { imgKey, subKey, exp: Date.now() + 6 * 60 * 60 * 1000 }
    return this._wbiCache
  }

  async _signWbi(params) {
    const { imgKey, subKey } = await this._getWbiKeys()
    const source = imgKey + subKey
    const mixinKey = MIXIN_KEY_ENC_TAB.map((index) => source[index]).join('').slice(0, 32)
    const wts = Math.floor(Date.now() / 1000)
    const all = { ...params, wts }
    const query = Object.keys(all)
      .sort()
      .map(
        (key) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(
            String(all[key]).replace(/[!'()*]/g, '')
          )}`
      )
      .join('&')
    const wRid = crypto.createHash('md5').update(query + mixinKey).digest('hex')
    return { ...all, w_rid: wRid }
  }

  async _api(pathname, options = {}) {
    const { params = {}, wbi = false, ...fetchOptions } = options
    const allParams = { ...params }
    if (wbi) Object.assign(allParams, await this._signWbi(params))

    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(allParams)) {
      if (value === undefined || value === null || value === '') continue
      query.set(key, String(value))
    }

    const url = `${API}${pathname}${query.toString() ? `?${query.toString()}` : ''}`
    const json = await this._fetchJson(url, fetchOptions)

    if (json.code === -101 || json.code === -111) throw authError()
    if (json.code !== 0) {
      throw new BiliError(json.code ?? 'API_ERROR', messageForCode(json.code, json.message))
    }
    return json.data
  }

  async me(force = false) {
    const json = await this._getNavRaw(force)
    if (json?.code !== 0) {
      if (json?.code === -101) throw authError('还没有登录，请先扫码登录')
      throw new BiliError(json?.code, messageForCode(json?.code, json?.message))
    }
    const data = json?.data
    if (!data?.isLogin) throw authError('还没有登录，请先扫码登录')
    return {
      mid: Number(data.mid || 0),
      name: String(data.uname || 'B 站用户'),
      face: normalizeUrl(data.face || ''),
      level: Number(data.level_info?.current_level || 0),
      vip: Boolean(data.vipStatus)
    }
  }

  async _fetchBuvid() {
    try {
      const json = await this._fetchJson(`${API}/x/frontend/finger/spi`, {
        cookie: false,
        throttle: false,
        timeout: 8000
      })
      const result = {}
      if (json?.data?.b_3) result.buvid3 = json.data.b_3
      if (json?.data?.b_4) result.buvid4 = json.data.b_4
      return result
    } catch {
      return {}
    }
  }

  async _applyLogin(cookies) {
    const buvid = await this._fetchBuvid()
    const previous = this.cookies
    const merged = {
      buvid3: previous.buvid3,
      buvid4: previous.buvid4,
      ...buvid,
      ...cookies
    }
    for (const key of Object.keys(merged)) {
      if (!merged[key]) delete merged[key]
    }

    this.cookies = merged
    this._resetCaches()

    try {
      const user = await this.me(true)
      if (!merged.DedeUserID) merged.DedeUserID = String(user.mid)
      this.cookies = merged
      this.saveCookies(merged)
      return user
    } catch (error) {
      this.cookies = previous
      this._resetCaches()
      throw error
    }
  }

  async loginQrGenerate() {
    const json = await this._fetchJson(
      `${PASSPORT}/x/passport-login/web/qrcode/generate?source=main-fe-header`,
      { throttle: false, origin: 'https://www.bilibili.com' }
    )
    if (json.code !== 0 || !json.data?.url || !json.data?.qrcode_key) {
      throw new BiliError(json.code || 'QR_ERROR', json.message || '获取登录二维码失败')
    }
    return { url: json.data.url, key: json.data.qrcode_key }
  }

  async loginQrPoll(key, onProgress) {
    if (!key) throw new BiliError('BAD_QR', '登录二维码无效，请刷新后重试')
    const { json, status, setCookies } = await this._fetchJson(
      `${PASSPORT}/x/passport-login/web/qrcode/poll?qrcode_key=${encodeURIComponent(
        key
      )}&source=main-fe-header`,
      { throttle: false, timeout: 10000, origin: 'https://www.bilibili.com', withMeta: true }
    )
    const parsedSetCookies = parseSetCookieHeaders(setCookies)
    if (json.code !== 0) {
      throw new BiliError(json.code || 'QR_ERROR', json.message || '登录状态查询失败')
    }

    const data = json.data || {}
    const code = Number(data.code)
    if (code === 86101) return { status: 'waiting' }
    if (code === 86090) return { status: 'scanned' }
    if (code === 86038) return { status: 'expired' }

    if (code === 0) {
      const fromUrl = parseLoginUrl(data.url)
      const fromHeader = pickLoginCookies(
        Object.fromEntries(parsedSetCookies.map((cookie) => [cookie.name, cookie.value]))
      )
      let cookies = { ...fromHeader, ...fromUrl }
      let credentialSource = cookies.SESSDATA ? (fromUrl.SESSDATA ? 'url' : 'set-cookie') : ''

      const refreshToken = typeof data.refresh_token === 'string' ? data.refresh_token : ''
      const timestamp = Number(data.timestamp) || 0

      this._debug('qr-poll-confirmed', {
        httpStatus: status,
        dataKeys: Object.keys(data),
        dataCode: data.code,
        dataMessage: data.message,
        url: sanitizeUrl(data.url),
        refreshTokenLength: refreshToken.length,
        timestamp,
        setCookieNames: parsedSetCookies.map((cookie) => cookie.name),
        headerLoginKeys: Object.keys(fromHeader),
        urlLoginKeys: Object.keys(fromUrl)
      })

      if (!cookies.SESSDATA && refreshToken && timestamp && this.completeQrLogin) {
        if (typeof onProgress === 'function') {
          try {
            onProgress('syncing')
          } catch {
            // ignore progress callback failures
          }
        }
        try {
          const existingBuvid = {
            buvid3: this.cookies.buvid3,
            buvid4: this.cookies.buvid4
          }
          if (!existingBuvid.buvid3) {
            Object.assign(existingBuvid, await this._fetchBuvid())
          }
          this._debug('qr-sync-buvid', {
            hasBuvid3: Boolean(existingBuvid.buvid3),
            hasBuvid4: Boolean(existingBuvid.buvid4)
          })
          const synced = await this.completeQrLogin({
            refreshToken,
            timestamp,
            setCookies: parsedSetCookies,
            seedCookies: existingBuvid
          })
          const syncedCookies = pickLoginCookies(synced?.cookies)
          if (syncedCookies.SESSDATA) {
            cookies = { ...cookies, ...syncedCookies }
            credentialSource = 'correspond'
          }
        } catch (error) {
          this._debug('qr-sync-error', { message: String(error?.message || error).slice(0, 200) })
        }
      }

      this._debug('qr-credential', {
        source: credentialSource,
        keys: Object.keys(cookies)
      })

      if (!cookies.SESSDATA) {
        throw new BiliError('LOGIN_FAILED', '登录成功但未获取到凭证，请重试')
      }
      const user = await this._applyLogin(cookies)
      return { status: 'success', user }
    }

    return { status: 'waiting' }
  }

  async cookieLogin(raw) {
    const cookies = parseCookieString(raw)
    if (!cookies.SESSDATA) {
      throw new BiliError('NO_SESSDATA', 'Cookie 里没有找到 SESSDATA，请检查后重试')
    }
    return this._applyLogin(cookies)
  }

  async logout() {
    this.cookies = {}
    this.saveCookies({})
    this._resetCaches()
  }

  async getFolders(force = false) {
    const user = await this.me()
    const key = String(user.mid)
    const cached = this._foldersCache.get(key)
    if (!force && cached && Date.now() < cached.exp) return cached.data

    const inflightKey = `folders:${key}`
    if (this._inflight.has(inflightKey)) return this._inflight.get(inflightKey)

    const task = (async () => {
      const data = await this._api('/x/v3/fav/folder/created/list-all', {
        params: {
          up_mid: user.mid,
          web_location: 333.1387,
          jsonp: 'jsonp'
        }
      })
      const list = Array.isArray(data?.list) ? data.list : []
      const folders = list.map((folder) => ({
        id: Number(folder.id),
        title: String(folder.title || '未命名收藏夹'),
        count: Number(folder.media_count || 0),
        attr: Number(folder.attr || 0)
      }))
      this._foldersCache.set(key, { data: folders, exp: Date.now() + 5 * 60 * 1000 })
      return folders
    })()

    this._inflight.set(inflightKey, task)
    try {
      return await task
    } finally {
      this._inflight.delete(inflightKey)
    }
  }

  async getResources(mediaId, page = 1, force = false) {
    const pageNumber = Math.max(1, Number(page) || 1)
    const key = `${mediaId}:${pageNumber}`
    const cached = this._resourcesCache.get(key)
    if (!force && cached && Date.now() < cached.exp) return cached.data

    const inflightKey = `resources:${key}`
    if (this._inflight.has(inflightKey)) return this._inflight.get(inflightKey)

    const task = (async () => {
      const data = await this._api('/x/v3/fav/resource/list', {
        params: {
          media_id: mediaId,
          pn: pageNumber,
          ps: 20,
          platform: 'web',
          order: 'mtime',
          type: 0,
          tid: 0,
          jsonp: 'jsonp'
        }
      })
      const items = Array.isArray(data?.medias) ? data.medias.map(mapMedia) : []
      const result = {
        items,
        hasMore: Boolean(data?.has_more),
        total: Number(data?.info?.media_count || 0)
      }
      this._resourcesCache.set(key, { data: result, exp: Date.now() + 3 * 60 * 1000 })
      return result
    })()

    this._inflight.set(inflightKey, task)
    try {
      return await task
    } finally {
      this._inflight.delete(inflightKey)
    }
  }

  async getCid(bvid) {
    if (!bvid) throw new BiliError('BAD_BVID', '视频信息不完整')
    const cached = this._cidCache.get(bvid)
    if (cached) return cached

    const inflightKey = `cid:${bvid}`
    if (this._inflight.has(inflightKey)) return this._inflight.get(inflightKey)

    const task = (async () => {
      const data = await this._api('/x/player/pagelist', {
        params: { bvid, jsonp: 'jsonp' }
      })
      const cid = Number(Array.isArray(data) ? data[0]?.cid : 0)
      if (!cid) throw new BiliError('NO_CID', '没有找到这个视频的播放信息')
      this._cidCache.set(bvid, cid)
      return cid
    })()

    this._inflight.set(inflightKey, task)
    try {
      return await task
    } finally {
      this._inflight.delete(inflightKey)
    }
  }

  async resolveAudio(bvid, force = false) {
    const quality = this.getSettings().quality || 'high'
    const key = `${bvid}:${quality}`
    const cached = this._playurlCache.get(key)
    if (!force && cached && Date.now() < cached.exp) return cached.data

    const inflightKey = `playurl:${key}`
    if (this._inflight.has(inflightKey)) return this._inflight.get(inflightKey)

    const task = (async () => {
      const cid = await this.getCid(bvid)
      const params = {
        bvid,
        cid,
        fnval: 4048,
        fnver: 0,
        fourk: 1,
        platform: 'pc',
        high_quality: 1
      }

      let data = null
      let firstError = null

      try {
        data = await this._api('/x/player/wbi/playurl', { params, wbi: true })
      } catch (error) {
        if (error.auth) throw error
        firstError = error
      }

      if (!data?.dash?.audio?.length) {
        try {
          data = await this._api('/x/player/playurl', { params })
        } catch (error) {
          if (error.auth) throw error
          if (!firstError) firstError = error
        }
      }

      const audioList = Array.isArray(data?.dash?.audio)
        ? data.dash.audio.filter((item) => item?.baseUrl || item?.base_url)
        : []

      if (audioList.length > 0) {
        const chosen = pickAudio(audioList, quality)
        const url = normalizeUrl(chosen.baseUrl || chosen.base_url)
        if (url) {
          const backups = [
            ...(Array.isArray(chosen.backupUrl) ? chosen.backupUrl : []),
            ...(Array.isArray(chosen.backup_url) ? chosen.backup_url : [])
          ]
            .map(normalizeUrl)
            .filter(Boolean)

          return {
            url,
            backups,
            cid,
            quality: QUALITY_LABELS[Number(chosen.id)] || '自动',
            mime: chosen.mimeType || 'audio/mp4',
            duration: Number(data?.timelength || 0) / 1000,
            expiresAt: Date.now() + 20 * 60 * 1000
          }
        }
      }

      let durlData = null
      try {
        durlData = await this._api('/x/player/playurl', {
          params: {
            bvid,
            cid,
            fnval: 0,
            fnver: 0,
            fourk: 0,
            platform: 'pc'
          }
        })
      } catch (error) {
        if (error.auth) throw error
        if (!firstError) firstError = error
      }

      const durl = durlData?.durl?.[0]
      if (durl?.url) {
        return {
          url: normalizeUrl(durl.url),
          backups: Array.isArray(durl.backup_url) ? durl.backup_url.map(normalizeUrl) : [],
          cid,
          quality: '自动',
          mime: 'video/mp4',
          duration: Number(durlData?.timelength || 0) / 1000,
          expiresAt: Date.now() + 15 * 60 * 1000
        }
      }

      throw firstError || new BiliError('NO_STREAM', '没有获取到可播放的音频流')
    })()

    this._inflight.set(inflightKey, task)
    try {
      const result = await task
      this._playurlCache.set(key, {
        data: result,
        exp: Math.min(Date.now() + 15 * 60 * 1000, result.expiresAt - 60 * 1000)
      })
      return result
    } finally {
      this._inflight.delete(inflightKey)
    }
  }

  async getLyrics(bvid) {
    const cached = this._lyricsCache.get(bvid)
    if (cached && Date.now() < cached.exp) return cached.data

    const inflightKey = `lyrics:${bvid}`
    if (this._inflight.has(inflightKey)) return this._inflight.get(inflightKey)

    const task = (async () => {
      const cid = await this.getCid(bvid)
      const params = { bvid, cid }
      let data = null
      let firstError = null

      try {
        data = await this._api('/x/player/wbi/v2', { params, wbi: true })
      } catch (error) {
        if (error.auth) throw error
        firstError = error
      }

      if (!data) {
        try {
          data = await this._api('/x/player/v2', { params })
        } catch (error) {
          if (error.auth) throw error
          if (!firstError) firstError = error
        }
      }

      if (!data) {
        return {
          lines: [],
          source: 'none',
          label: '',
          message: firstError?.message || '暂时无法获取字幕'
        }
      }

      const subtitle = data.subtitle || {}
      const subtitles = Array.isArray(subtitle.subtitles)
        ? subtitle.subtitles.filter((item) => item && (item.subtitle_url || item.subtitleUrl))
        : []

      if (subtitles.length === 0) {
        return {
          lines: [],
          source: 'none',
          label: '',
          aiStatus: Number(subtitle.ai_status || 0),
          message: ''
        }
      }

      const chosen = chooseSubtitle(subtitles)
      const rawUrl = chosen.subtitle_url || chosen.subtitleUrl
      const subtitleUrl = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl

      let payload
      try {
        payload = await this._fetchJson(subtitleUrl, {
          referer: `https://www.bilibili.com/video/${bvid}`,
          timeout: 20000,
          throttle: false
        })
      } catch {
        return {
          lines: [],
          source: 'none',
          label: chosen.lan_doc || '',
          message: '字幕下载失败，稍后可以再试一次'
        }
      }

      const body = Array.isArray(payload?.body) ? payload.body : []
      const lines = body
        .map((item) => ({
          from: Number(item.from) || 0,
          to: Number(item.to) || 0,
          text: String(item.content || '')
            .replace(/\r/g, '')
            .trim()
        }))
        .filter((item) => item.text.length > 0)
        .sort((a, b) => a.from - b.from)

      for (let index = 0; index < lines.length; index += 1) {
        if (!lines[index].to || lines[index].to <= lines[index].from) {
          lines[index].to = lines[index + 1]?.from || lines[index].from + 4
        }
      }

      const isAi =
        /^ai-/.test(chosen.lan || '') || /自动生成/.test(chosen.lan_doc || '')

      const result = {
        lines,
        source: isAi ? 'ai' : 'cc',
        label: chosen.lan_doc || (isAi ? 'AI 字幕' : '字幕'),
        aiStatus: Number(subtitle.ai_status || 0)
      }
      this._lyricsCache.set(bvid, { data: result, exp: Date.now() + 60 * 60 * 1000 })
      return result
    })()

    this._inflight.set(inflightKey, task)
    try {
      return await task
    } finally {
      this._inflight.delete(inflightKey)
    }
  }
}

module.exports = { BiliClient }
