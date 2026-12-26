import { preview } from 'vite'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const dir = fileURLToPath(new URL('../outputs/pages', import.meta.url))
assert(existsSync(dir + '/index.html'), 'Run npm run build:pages first')
const server = await preview({
  base: '/shunshou/',
  configFile: false,
  envFile: false,
  publicDir: false,
  build: { outDir: dir },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const { port } = server.httpServer.address()
  process.env.SHUNSHOU_BASE_URL = 'http://127.0.0.1:' + port + '/shunshou'
  process.env.SHUNSHOU_TEST_PAGES = '1'
  await import('./media.mjs')
  await import('./pictures.mjs')
  await import('./organize.mjs')
} finally {
  await server.close()
}
