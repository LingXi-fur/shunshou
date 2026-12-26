import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
const root = fileURLToPath(new URL('../../', import.meta.url))

// Render the same components used by interactive routes. No browser or dev
// server is needed and the temporary server modules never enter public/.
export async function render(template) {
  const work = join(root, 'work')
  mkdirSync(work, { recursive: true })
  const outDir = mkdtempSync(join(work, 'shop-render-'))
  try {
    await build({
      root,
      configFile: false,
      envFile: false,
      publicDir: false,
      logLevel: 'error',
      plugins: [react()],
      resolve: { alias: { '@': root } },
      build: {
        ssr: join(root, 'scripts/light/render.tsx'),
        target: 'node22',
        outDir,
        copyPublicDir: false,
        rolldownOptions: { output: { entryFileNames: 'render.mjs' } },
      },
    })
    const { localHome, storefront } = await import(pathToFileURL(join(outDir, 'render.mjs')).href)
    return template ? storefront(template) : localHome()
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}
