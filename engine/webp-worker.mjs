// browser-assets.mjs copies this module alongside the encoder and its WASM binary.
// The worker receives uncompressed RGBA only, never the source file or its name.
import createModule from './webp_enc.js'
import { defaultOptions } from './webp-options.js'

let codec
self.onmessage = async ({ data }) => {
  try {
    codec ??= createModule({ noInitialRun: true })
    const engine = await codec
    const encoded = engine.encode(data.rgba, data.width, data.height, {
      ...defaultOptions,
      quality: Math.round(data.quality * 100),
      method: 3,
      low_memory: 1,
    })
    if (!encoded?.length) throw new Error('No WebP output')
    const bytes = encoded.slice()
    self.postMessage(bytes.buffer, [bytes.buffer])
  } catch {
    self.postMessage(null)
  }
}
