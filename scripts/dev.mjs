import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import path from 'node:path'
import electronPath from 'electron'

const demo = process.argv.includes('--demo')
const server = await createServer({
  configFile: path.resolve('vite.config.mjs')
})
await server.listen()
server.printUrls()

const url = server.resolvedUrls?.local?.[0] ?? 'http://localhost:5173/'
const child = spawn(electronPath, ['.'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: url,
    BILIM_DEMO: demo ? '1' : ''
  }
})

let closing = false
async function shutdown(code = 0) {
  if (closing) return
  closing = true
  try {
    await server.close()
  } catch {
    // ignore
  }
  process.exit(code)
}

child.on('exit', (code) => shutdown(code ?? 0))
process.on('SIGINT', () => {
  child.kill()
  shutdown(0)
})
process.on('SIGTERM', () => {
  child.kill()
  shutdown(0)
})
