// Run after both production builds. Inspect the shipped Worker without running
// a browser, a database or an HTTP server. Browser smoke tests also cover the
// dynamic imports after the first interaction.
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { routes } from '../lib/catalog.ts'
import worker from '../dist/server/index.js'
const live = (path, method = 'GET') =>
  worker.fetch(new Request('https://local.invalid' + path, { method }), {}, {})
for (const path of ['/', '/missing-route', ...routes.map((name) => '/' + name)]) {
  const res = await live(path + '?test=SHOULD_NEVER_APPEAR')
  const html = await res.text()
  const missing = path === '/missing-route'
  assert.equal(res.status, missing ? 404 : 200, path)
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  assert.match(res.headers.get('content-type'), /^text\/html/)
  assert(!html.includes('SHOULD_NEVER_APPEAR'))
  if (missing) continue
  assert(html.includes('data-screen="' + (path.slice(1) || 'home') + '"'), path)
  assert(!html.includes('<template'), 'unfinished render ' + path)
  assert(!html.includes('<script>') && !html.includes('/_next/'))
  if (path === '/inbox') {
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.match(html, /name="robots" content="noindex"/)
    assert(!/#owner=[a-f0-9]{48}/.test(html))
  }
  assert.equal(await (await live(path, 'HEAD')).text(), '')
}
assert.equal((await live('/roster', 'POST')).status, 405)
assert(!existsSync('dist/client/_next'))
console.log('PASS all public routes, headers, inbox, missing route and no duplicate client')
const compressed = (bytes) => gzipSync(bytes, { level: 6 }).length
for (const [root, html] of [
  ['dist/client', await (await live('/')).text()],
  ['outputs/pages', readFileSync('outputs/pages/index.html', 'utf8')],
]) {
  const assets = new Set(
    Array.from(html.matchAll(/<(?:link|script|img)\b[^>]*?\b(?:href|src)="([^"]+)"/g), (hit) => hit[1]),
  )
  let size = compressed(html),
    js = 0
  assert.equal((html.match(/class="product /g) || []).length, 12)
  for (const file of assets) {
    assert(/^\.?\/[\w.-]+(?:\/[\w.-]+)*$/.test(file) && !file.includes('..'), file)
    assert(!/engine|react-|pdf-|jsQR-|share\.png|pictures-|result-card-/.test(file), file)
    const bytes = readFileSync(join(root, file))
    const gz = compressed(bytes)
    size += gz
    if (file.endsWith('.js')) js += gz
  }
  assert(js > 0 && js <= 4096, root + ' initial JS ' + js)
  assert(size <= 20480, root + ' initial assets ' + size)
  console.log(
    'PASS ' +
      root +
      ' initial documents and assets: ' +
      (assets.size + 1) +
      ' files, ' +
      size +
      ' bytes at gzip level 6 including ' +
      js +
      ' bytes of JS',
  )
}
