'use strict'

/**
 * 本地封装的 B 站官方 wasm_rsa_encrypt 模块（wasm-bindgen 产物）。
 * 用于生成扫码登录完成后 correspond 同步页所需的加密参数，避免在主进程加载远程脚本。
 */

const fs = require('node:fs')
const path = require('node:path')

const WASM_FILE = path.join(__dirname, 'vendor', 'wasm_rsa_encrypt_bg.wasm')

let readyPromise = null
let wasm = null

const heap = new Array(32).fill(undefined)
heap.push(undefined, null, true, false)
let heapNext = heap.length
let cachedUint8 = null
let cachedInt32 = null
let lastStringLength = 0

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true })

function getUint8() {
  if (!cachedUint8 || cachedUint8.buffer !== wasm.memory.buffer) {
    cachedUint8 = new Uint8Array(wasm.memory.buffer)
  }
  return cachedUint8
}

function getInt32() {
  if (!cachedInt32 || cachedInt32.buffer !== wasm.memory.buffer) {
    cachedInt32 = new Int32Array(wasm.memory.buffer)
  }
  return cachedInt32
}

function getObject(index) {
  return heap[index]
}

function dropObject(index) {
  if (index < 36) return
  heap[index] = heapNext
  heapNext = index
}

function takeObject(index) {
  const value = getObject(index)
  dropObject(index)
  return value
}

function addHeapObject(value) {
  if (heapNext === heap.length) heap.push(heap.length + 1)
  const index = heapNext
  heapNext = heap[index]
  heap[index] = value
  return index
}

function getString(ptr, len) {
  return decoder.decode(getUint8().subarray(ptr, ptr + len))
}

function passString(value, malloc, realloc) {
  const buf = encoder.encode(value)
  const ptr = malloc(buf.length)
  getUint8().subarray(ptr, ptr + buf.length).set(buf)
  lastStringLength = buf.length
  return ptr
}

function getArrayU8(ptr, len) {
  return getUint8().subarray(ptr, ptr + len)
}

async function load() {
  const bytes = fs.readFileSync(WASM_FILE)
  const imports = {
    wbg: {
      __wbindgen_json_serialize: (arg0, arg1) => {
        const value = takeObject(arg1)
        const ptr = passString(
          JSON.stringify(value === undefined ? null : value),
          wasm.__wbindgen_malloc,
          wasm.__wbindgen_realloc
        )
        const len = lastStringLength
        getInt32()[arg0 / 4 + 1] = len
        getInt32()[arg0 / 4 + 0] = ptr
      },
      __wbindgen_object_drop_ref: (arg0) => {
        takeObject(arg0)
      },
      __wbg_log_da30ae7b677263c7: (arg0, arg1) => {
        console.log(getString(arg0, arg1))
      },
      __wbg_new_59cb74e423758ede: () => addHeapObject(new Error()),
      __wbg_stack_558ba5917b466edd: (arg0, arg1) => {
        const stack = getObject(arg1).stack
        const ptr = passString(
          stack,
          wasm.__wbindgen_malloc,
          wasm.__wbindgen_realloc
        )
        const len = lastStringLength
        getInt32()[arg0 / 4 + 1] = len
        getInt32()[arg0 / 4 + 0] = ptr
      },
      __wbg_error_4bb6c2a97407129a: (arg0, arg1) => {
        console.error(getString(arg0, arg1))
      },
      __wbg_randomFillSync_d5bd2d655fdf256a: (arg0, arg1, arg2) => {
        getObject(arg0).randomFillSync(getArrayU8(arg1, arg2))
      },
      __wbg_getRandomValues_f5e14ab7ac8e995d: (arg0, arg1, arg2) => {
        getObject(arg0).getRandomValues(getArrayU8(arg1, arg2))
      },
      __wbg_self_1b7a39e3a92c949c: () => {
        try {
          return addHeapObject(globalThis)
        } catch (error) {
          wasm.__wbindgen_exn_store(addHeapObject(error))
          return undefined
        }
      },
      __wbg_crypto_968f1772287e2df0: (arg0) => addHeapObject(getObject(arg0).crypto),
      __wbg_getRandomValues_a3d34b4fee3c2869: (arg0) => addHeapObject(getObject(arg0).getRandomValues),
      __wbg_require_604837428532a733: (arg0, arg1) => addHeapObject(require(getString(arg0, arg1))),
      __wbindgen_is_undefined: (arg0) => getObject(arg0) === undefined
    }
  }

  const { instance } = await WebAssembly.instantiate(bytes, imports)
  wasm = instance.exports
  if (wasm.__wbindgen_start) wasm.__wbindgen_start()
}

function ready() {
  if (!readyPromise) {
    readyPromise = load().catch((error) => {
      readyPromise = null
      throw error
    })
  }
  return readyPromise
}

function toHex(text) {
  let out = ''
  for (let i = 0; i < text.length; i += 1) {
    out += text.charCodeAt(i).toString(16)
  }
  return out
}

async function encryptPlaintext(plaintext, digest = 'SHA256') {
  await ready()
  let ptr = 0
  let len = 0
  try {
    wasm.encrypt(8, addHeapObject({ data: toHex(plaintext), digest }))
    ptr = getInt32()[2]
    len = getInt32()[3]
    return getString(ptr, len)
  } finally {
    if (ptr || len) wasm.__wbindgen_free(ptr, len)
  }
}

/**
 * 扫码登录成功后，correspond 页面地址所需的密文：encrypt("set_" + timestamp)
 */
function encryptSetToken(timestamp) {
  return encryptPlaintext(`set_${timestamp}`)
}

/**
 * Cookie 续期时 correspond 页面地址所需的密文：encrypt("refresh_" + timestamp)
 */
function encryptRefreshToken(timestamp) {
  return encryptPlaintext(`refresh_${timestamp}`)
}

module.exports = {
  encryptPlaintext,
  encryptSetToken,
  encryptRefreshToken
}
