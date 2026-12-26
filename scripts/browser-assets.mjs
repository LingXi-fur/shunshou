import fs from 'node:fs'
import { join } from 'node:path'
const dir = join('public', 'engine')
fs.mkdirSync(dir, { recursive: true })
function copy(from, to) {
  fs.copyFileSync(join('node_modules', from), join(dir, to))
}
for (const lang of ['chi_sim', 'eng'])
  copy(
    '@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz',
    lang + '.traineddata.gz',
  )
copy('tesseract.js/dist/worker.min.js', 'worker.min.js')
copy('tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js')
copy('pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs')
for (const name of ['webp_enc.js', 'webp_enc.wasm']) {
  copy('@jsquash/webp/codec/enc/' + name, name)
  fs.chmodSync(join(dir, name), 0o644)
}
copy('@jsquash/webp/meta.js', 'webp-options.js')
copy('@jsquash/webp/LICENSE', 'webp-LICENSE.txt')
copy('@jsquash/webp/codec/LICENSE.codec.md', 'libwebp-LICENSE.txt')
fs.copyFileSync('scripts/webp-worker.mjs', join(dir, 'webp-worker.mjs'))
for (const name of [
  'tesseract.js',
  'tesseract.js-core',
  'pdfjs-dist',
  '@tesseract.js-data/chi_sim',
  '@tesseract.js-data/eng',
]) {
  for (const file of ['LICENSE', 'LICENSE.md', 'LICENSE.txt'])
    if (fs.existsSync(join('node_modules', name, file)))
      copy(name + '/' + file, name.replaceAll('/', '-') + '-LICENSE.txt')
}
fs.cpSync('node_modules/pdfjs-dist/cmaps', join(dir, 'cmaps'), { recursive: true })
