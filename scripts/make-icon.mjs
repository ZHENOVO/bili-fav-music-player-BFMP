// Generates build/icon.png (512x512) without any image dependencies.
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(root, 'build', 'icon.png')
const SIZE = 512
const SS = 2

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t
const mixColor = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)]
const over = (base, color, alpha) => mixColor(base, color, clamp01(alpha))

function sdRoundedRect(x, y, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(x - cx) - (halfW - radius)
  const dy = Math.abs(y - cy) - (halfH - radius)
  const ax = Math.max(dx, 0)
  const ay = Math.max(dy, 0)
  return Math.hypot(ax, ay) + Math.min(Math.max(dx, dy), 0) - radius
}

// Inward depth of a convex triangle (positive inside).
const TRI = [
  [226, 176],
  [226, 336],
  [366, 256]
]
function triDepth(px, py) {
  let depth = Infinity
  for (let i = 0; i < 3; i += 1) {
    const [ax, ay] = TRI[i]
    const [bx, by] = TRI[(i + 1) % 3]
    const ex = bx - ax
    const ey = by - ay
    const len = Math.hypot(ex, ey)
    const cross = (ex * (py - ay) - ey * (px - ax)) / len
    depth = Math.min(depth, -cross)
  }
  return depth
}

function sample(x, y) {
  const sdf = sdRoundedRect(x, y, 256, 256, 232, 232, 116)
  if (sdf >= 1.2) return [0, 0, 0, 0]

  // Base diagonal gradient: #ff9ab8 -> #fb7299 -> #de3a76
  const t = clamp01((x - 24 + (y - 24)) / (464 * 2))
  let color =
    t < 0.5
      ? mixColor([255, 156, 186], [251, 114, 153], t * 2)
      : mixColor([251, 114, 153], [220, 56, 116], (t - 0.5) * 2)

  // Glossy highlight top-left
  const gloss = Math.exp(-((x - 140) ** 2 + (y - 92) ** 2) / (2 * 118 ** 2)) * 0.3
  color = over(color, [255, 255, 255], gloss)

  // Warm coral glow bottom-right + cool violet shade top-right
  const glow = Math.exp(-((x - 430) ** 2 + (y - 430) ** 2) / (2 * 150 ** 2)) * 0.28
  color = over(color, [255, 130, 106], glow)
  const violet = Math.exp(-((x - 470) ** 2 + (y - 60) ** 2) / (2 * 150 ** 2)) * 0.18
  color = over(color, [120, 70, 190], violet)
  const vignette = Math.exp(-((x - 70) ** 2 + (y - 470) ** 2) / (2 * 170 ** 2)) * 0.16
  color = over(color, [70, 16, 40], vignette)

  // Inner rim highlight
  const rim = (1 - smoothstep(-5, 0, sdf)) * 0.34
  color = over(color, [255, 255, 255], rim)

  // Vinyl disc
  const dist = Math.hypot(x - 256, y - 256)
  const disc = 1 - smoothstep(-0.7, 0.7, dist - 152)
  color = over(color, [28, 8, 18], disc * 0.26)

  const ring = (radius, width) =>
    1 - smoothstep(width / 2 - 0.55, width / 2 + 0.55, Math.abs(dist - radius))
  color = over(color, [255, 255, 255], ring(150, 2.8) * 0.34 * disc)
  color = over(color, [255, 255, 255], ring(136, 1.7) * 0.16 * disc)
  color = over(color, [255, 255, 255], ring(119, 1.7) * 0.12 * disc)
  color = over(color, [255, 255, 255], ring(104, 1.5) * 0.09 * disc)

  // Soft sheen wedge across the upper-left of the disc
  const ang = Math.atan2(y - 256, x - 256)
  const wedge = Math.max(0, Math.cos(ang + 2.25) ** 10)
  color = over(color, [255, 255, 255], wedge * disc * 0.14)

  // Label center plate behind the play mark
  const label = 1 - smoothstep(-0.7, 0.7, dist - 96)
  color = over(color, [255, 255, 255], label * 0.13)

  // Play triangle with a soft shadow
  const shadow = smoothstep(-5, 5, triDepth(x, y - 8)) * 0.2
  color = over(color, [60, 12, 30], shadow)
  const tri = smoothstep(-0.45, 0.45, triDepth(x, y))
  const mark = mixColor([255, 255, 255], [255, 228, 238], clamp01((y - 176) / 320) * 0.55)
  color = over(color, mark, tri)

  return [color[0], color[1], color[2]]
}

function rgbaAt(x, y) {
  return sample(x, y)
}

function coverage(x, y) {
  const sdf = sdRoundedRect(x, y, 256, 256, 232, 232, 116)
  return 1 - smoothstep(-0.6, 0.6, sdf)
}

// Render supersampled
const big = new Float32Array(SIZE * SS * SIZE * SS * 4)
const W = SIZE * SS
for (let py = 0; py < W; py += 1) {
  for (let px = 0; px < W; px += 1) {
    const x = (px + 0.5) / SS
    const y = (py + 0.5) / SS
    const [r, g, b] = rgbaAt(x, y)
    const a = coverage(x, y)
    const i = (py * W + px) * 4
    big[i] = r
    big[i + 1] = g
    big[i + 2] = b
    big[i + 3] = a * 255
  }
}

// Downsample
const rgba = Buffer.alloc(SIZE * SIZE * 4)
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    let r = 0
    let g = 0
    let b = 0
    let a = 0
    for (let sy = 0; sy < SS; sy += 1) {
      for (let sx = 0; sx < SS; sx += 1) {
        const i = ((y * SS + sy) * W + (x * SS + sx)) * 4
        r += big[i]
        g += big[i + 1]
        b += big[i + 2]
        a += big[i + 3]
      }
    }
    const n = SS * SS
    const o = (y * SIZE + x) * 4
    // premultiplied-ish safe conversion: samples outside icon already have alpha 0 and color 0
    rgba[o] = Math.round(clamp01(r / n / 255) * 255)
    rgba[o + 1] = Math.round(clamp01(g / n / 255) * 255)
    rgba[o + 2] = Math.round(clamp01(b / n / 255) * 255)
    rgba[o + 3] = Math.round(clamp01(a / n / 255) * 255)
  }
}

// PNG encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([length, typeBuf, data, crcBuf])
}

const stride = SIZE * 4 + 1
const raw = Buffer.alloc(stride * SIZE)
for (let y = 0; y < SIZE; y += 1) {
  raw[y * stride] = 0
  rgba.copy(raw, y * stride + 1, y * SIZE * 4, (y + 1) * SIZE * 4)
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(SIZE, 0)
ihdr.writeUInt32BE(SIZE, 4)
ihdr[8] = 8
ihdr[9] = 6
ihdr[10] = 0
ihdr[11] = 0
ihdr[12] = 0

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
])

mkdirSync(path.dirname(OUT), { recursive: true })
writeFileSync(OUT, png)
console.log(`[icon] wrote ${OUT} (${png.length} bytes)`)
