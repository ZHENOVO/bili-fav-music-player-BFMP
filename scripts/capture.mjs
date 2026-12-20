// Captures demo-mode screenshots of BFMP into ./screenshots using Electron.
// Usage: node scripts/capture.mjs [login|library|nowplaying|settings|all]
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'screenshots')
const target = (process.argv[2] || 'all').toLowerCase()

const shots = [
  { name: 'login', hash: 'login', delay: 4200 },
  { name: 'login-light', hash: 'login', delay: 4200, theme: 'light' },
  { name: 'library', hash: '', delay: 3600 },
  { name: 'library-light', hash: '', delay: 3600, theme: 'light' },
  { name: 'nowplaying', hash: 'nowplaying', delay: 4200 },
  { name: 'nowplaying-light', hash: 'nowplaying', delay: 4200, theme: 'light' },
  { name: 'settings', hash: 'settings', delay: 3600 },
  { name: 'settings-light', hash: 'settings', delay: 3600, theme: 'light' }
]

const selected = target === 'all' ? shots : shots.filter((shot) => shot.name === target)
if (selected.length === 0) {
  console.error(`未知的截图目标：${target}（可选 login / library / nowplaying / settings / all）`)
  process.exit(1)
}

function run(shot) {
  return new Promise((resolve, reject) => {
    const out = path.join(outDir, `${shot.name}.png`)
    const child = spawn(electronPath, ['.'], {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        BFMP_DEMO: '1',
        BFMP_CAPTURE: out,
        BFMP_CAPTURE_HASH: shot.hash,
        BFMP_CAPTURE_DELAY: String(shot.delay),
        ...(shot.theme ? { BFMP_CAPTURE_THEME: shot.theme } : {})
      }
    })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (!existsSync(out)) {
        reject(new Error(`截图未生成：${out}（退出码 ${code}）`))
        return
      }
      console.log(`[capture] ${shot.name} -> ${out}`)
      resolve(out)
    })
  })
}

for (const shot of selected) {
  await run(shot)
}
console.log('[capture] 完成')
