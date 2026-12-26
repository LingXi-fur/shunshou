import { engineRoot } from '@/lib/hosting'
import { bounds, scanBars, detectSensitive, type Word, type Box } from './privacy'
import type { Worker as OcrWorker } from 'tesseract.js'
export async function scanCodes(canvas: HTMLCanvasElement) {
  const { default: jsQR } = await import('jsqr')
  const c = document.createElement('canvas')
  const scale = Math.min(1, 1500 / Math.max(canvas.width, canvas.height))
  c.width = Math.max(1, Math.round(canvas.width * scale))
  c.height = Math.max(1, Math.round(canvas.height * scale))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(canvas, 0, 0, c.width, c.height)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const boxes: Box[] = []
  for (let i = 0; i < 5; i++) {
    const qr = jsQR(img.data, c.width, c.height)
    if (!qr) break
    const q = qr.location
    const pts = [q.bottomLeftCorner, q.bottomRightCorner, q.topRightCorner, q.topLeftCorner]
    const x = Math.min(...pts.map((p) => p.x)),
      y = Math.min(...pts.map((p) => p.y))
    const b = bounds(
      x,
      y,
      Math.max(...pts.map((p) => p.x)) - x,
      Math.max(...pts.map((p) => p.y)) - y,
      c.width,
      c.height,
      '二维码',
      9,
    )
    boxes.push(b)
    for (let y = b.y; y < b.y + b.h; y++)
      img.data.fill(255, (y * c.width + b.x) * 4, (y * c.width + b.x + b.w) * 4)
  }
  boxes.push(...scanBars(img.data, c.width, c.height))
  return boxes.map((b) =>
    bounds(b.x / scale, b.y / scale, b.w / scale, b.h / scale, canvas.width, canvas.height, b.label, 3),
  )
}
export async function openReader(progress: (p: number) => void): Promise<OcrWorker> {
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  const base = engineRoot()
  const w = await createWorker(['chi_sim', 'eng'], OEM.LSTM_ONLY, {
    workerPath: base + '/worker.min.js',
    langPath: base,
    corePath: base + '/tesseract-core-lstm.wasm.js',
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') progress(Math.round(m.progress * 100))
    },
    errorHandler: () => {},
  })
  try {
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '170' })
    return w
  } catch (e) {
    await w.terminate()
    throw e
  }
}
export async function scanText(worker: OcrWorker, c: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  const scale = Math.min(1.6, 2060 / Math.max(c.width, c.height))
  small.width = Math.max(1, Math.round(c.width * scale))
  small.height = Math.max(1, Math.round(c.height * scale))
  small.getContext('2d')!.drawImage(c, 0, 0, small.width, small.height)
  const { data } = await worker.recognize(small, {}, { text: true, blocks: true })
  const words: Word[] = []
  for (const block of data.blocks || [])
    for (const p of block.paragraphs)
      for (const l of p.lines)
        for (const w of l.words) {
          const b = w.bbox
          words.push({
            text: w.text,
            x: b.x0 / scale,
            y: b.y0 / scale,
            w: (b.x1 - b.x0) / scale,
            h: (b.y1 - b.y0) / scale,
          })
        }
  return detectSensitive(words, c.width, c.height)
}
