import { build } from 'vite'
import { render } from '../light/prerender.mjs'
import { rolldownOptions } from '../light/chunks.mjs'
import react from '@vitejs/plugin-react'
import { copyFileSync, cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../../', import.meta.url))
const source = join(root, 'scripts/pages')
const out = join(root, 'outputs/pages')
await build({
  root: source,
  base: './',
  configFile: false,
  envFile: false,
  publicDir: false,
  resolve: {
    alias: [
      { find: '@/lib/transport', replacement: join(source, 'offline.ts') },
      { find: '@/lib/hosting', replacement: join(source, 'hosting.ts') },
      { find: '@', replacement: root },
    ],
  },
  plugins: [react()],
  build: { outDir: out, emptyOutDir: true, sourcemap: false, rolldownOptions },
})
const html = join(out, 'index.html')
const snapshot = await render()
const document = readFileSync(html, 'utf8')
assert(document.includes('<!--front-->') && snapshot.includes('local-shelf'))
writeFileSync(
  html,
  document.replace('<!--front-->', () => snapshot),
)
for (const filename of readdirSync(join(out, 'assets'))) {
  if (filename.endsWith('.js')) {
    const src = readFileSync(join(out, 'assets', filename), 'utf8')
    assert(!/\/api\/(v1|upload)|生成分享链接/.test(src), 'Unexpected room API in local-only build')
    assert(
      !/location\.origin\s*\+\s*["'`][/]engine/.test(src),
      'Engine assets must use the Pages project path',
    )
  }
}
for (const file of ['favicon.svg', 'shop.svg']) copyFileSync(join(root, 'public', file), join(out, file))
cpSync(join(root, 'public/engine'), join(out, 'engine'), { recursive: true })
const licenses = [readFileSync(join(root, 'LICENSE'), 'utf8')]
for (const library of [
  '@jsquash/webp',
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'diff',
  'fflate',
  'jsqr',
  'pdfjs-dist',
  'tesseract.js',
  'tesseract.js-core',
  '@tesseract.js-data/eng',
  '@tesseract.js-data/chi_sim',
]) {
  const dir = join(root, 'node_modules', library)
  const name = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].find((file) => existsSync(join(dir, file)))
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  licenses.push(
    library + ' ' + pkg.version + '\n' + (name ? readFileSync(join(dir, name), 'utf8') : pkg.license),
  )
}
licenses.push('libwebp\n' + readFileSync(join(out, 'engine/libwebp-LICENSE.txt'), 'utf8'))
licenses.push('PDF.js CMaps\n' + readFileSync(join(out, 'engine/cmaps/LICENSE'), 'utf8'))
writeFileSync(join(out, 'licenses.txt'), licenses.join('\n\n'))
writeFileSync(join(out, '.nojekyll'), '')
console.log('Static site prepared in outputs/pages')
