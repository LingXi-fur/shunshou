import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { rolldownOptions } from './chunks.mjs'
import { render } from './prerender.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const outDir = join(root, 'public/quick')
const work = join(root, 'work/quick-html')
const entry = join(outDir, 'index.html')
if (existsSync(outDir)) {
  // Never empty an unrelated directory.
  const files = readdirSync(outDir)
  assert(
    files.every((f) => f === 'index.html' || /^[\w-]+\.(js|css)$/.test(f)) &&
      (!files.length || existsSync(join(work, 'generated.json'))),
    'Unexpected public/quick contents',
  )
  const prev = files.length ? JSON.parse(readFileSync(join(work, 'generated.json'), 'utf8')) : []
  assert(
    files.every((f) => prev.includes(f)),
    'Remove custom files from public/quick before building',
  )
}
mkdirSync(work, { recursive: true })
await build({
  root: join(root, 'scripts/light'),
  base: '/quick/',
  envFile: false,
  configFile: false,
  publicDir: false,
  resolve: { alias: { '@': root } },
  plugins: [react()],
  build: { outDir, emptyOutDir: true, assetsDir: '', sourcemap: false, rolldownOptions },
})
writeFileSync(join(work, 'generated.json'), JSON.stringify(readdirSync(outDir)))
const template = readFileSync(entry, 'utf8')
assert(template.includes('<!--meta-->') && template.includes('<!--front-->'))
const pages = await render(template)
assert(pages['/'].includes('SHUNSHOU STORE'))
for (const [path, html] of Object.entries(pages)) {
  assert(!html.includes('<!--$!-->') && !html.includes('<template'), 'Unfinished render for ' + path)
  assert(html.includes('/quick/') && html.includes('<title>') && !html.includes('<!--front-->'), path)
  assert(!html.includes('/Users/') && !html.includes('appgprj_'), path)
  assert(html.includes('data-screen="' + (path.slice(1) || 'home') + '"'), path)
}
writeFileSync(join(work, 'pages.json'), JSON.stringify(pages))
unlinkSync(entry)
console.log(
  'Rendered ' + Object.keys(pages).length + ' public routes. No visits or submitted data are included.',
)
