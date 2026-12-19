'use strict'

class BiliError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'BiliError'
    this.code = code
    this.auth = Boolean(options.auth)
  }
}

function authError(message = '登录状态已失效，请重新登录') {
  return new BiliError(-101, message, { auth: true })
}

function messageForCode(code, fallback) {
  switch (code) {
    case -101:
    case -111:
      return '登录状态已失效，请重新登录'
    case -352:
      return 'B 站安全校验未通过，请稍后重试'
    case -412:
      return '请求被 B 站暂时拦截，请稍后再试'
    case -509:
      return '请求有点频繁，休息一下再试'
    case -404:
      return '内容不存在或已经失效'
    case -10403:
      return '该内容受地区限制，无法播放'
    case 62002:
      return '稿件不可见'
    case 87008:
      return '该音频需要大会员，已为你尝试普通音质'
    case 403:
      return '没有访问权限，请重新登录后再试'
    default:
      return fallback || 'B 站接口返回了一个错误'
  }
}

module.exports = {
  BiliError,
  authError,
  messageForCode
}
