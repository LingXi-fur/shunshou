import { engineRoot } from '@/lib/hosting'
import { bounds, scanBars, detectSensitive, type Word, type Box } from './privacy'
import type { Page as OcrPage } from 'tesseract.js'
export async function scanCodes(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const { default: jsQR } = await import('jsqr')
  signal.throwIfAborted()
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
// Keep the browser worker handle from the first request. The high-level factory in
// Tesseract.js 6.0.1 only exposes terminate() once both language packs are ready.
// Use its pinned, same-origin worker protocol with one job in flight per scan.
export async function openReader(signal: AbortSignal, progress: (label: string) => void) {
  signal.throwIfAborted()
  const base = engineRoot()
  const worker = new Worker(base + '/worker.min.js')
  let closed = false
  let job = 0
  let rejectJob: ((reason: Error) => void) | undefined
  function close() {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', close)
    worker.terminate()
    rejectJob?.(signal.reason ?? new Error('文字识别已停止。'))
    rejectJob = undefined
  }
  signal.addEventListener('abort', close, { once: true })
  worker.onerror = worker.onmessageerror = () => close()
  function run<T = unknown>(action: string, payload: object, transfers: Transferable[] = []) {
    signal.throwIfAborted()
    if (closed) throw new Error('文字识别已停止。')
    const jobId = String(++job)
    return new Promise<T>((resolve, reject) => {
      rejectJob = reject
      worker.onmessage = ({ data: message }) => {
        if (signal.aborted || message.jobId !== jobId || message.action !== action) return
        if (message.status === 'progress') {
          if (message.data.status === 'recognizing text')
            progress('文字识别 ' + Math.round(message.data.progress * 100) + '%')
          return
        }
        rejectJob = undefined
        if (message.status === 'resolve') resolve(message.data)
        else reject(new Error('本机文字识别失败。'))
      }
      worker.postMessage({ workerId: 'local', jobId, action, payload }, transfers)
    })
  }
  try {
    const langs = ['chi_sim', 'eng']
    progress('加载文字识别引擎…')
    await run('load', { options: { lstmOnly: true, corePath: base + '/tesseract-core-lstm.wasm.js' } })
    progress('加载中文和英文识别模型…')
    await run('loadLanguage', { langs, options: { langPath: base, lstmOnly: true, gzip: true } })
    progress('准备识别文字…')
    await run('initialize', { langs, oem: 1, config: {} })
    await run('setParameters', { params: { tessedit_pageseg_mode: '11', user_defined_dpi: '170' } })
  } catch (e) {
    close()
    throw e
  }
  return async (canvas: HTMLCanvasElement) => {
    signal.throwIfAborted()
    const { image, scale } = await scaledPng(canvas)
    const data = await run<OcrPage>(
      'recognize',
      { image, options: {}, output: { text: true, blocks: true } },
      [image.buffer],
    )
    return sensitiveWords(data, scale, canvas)
  }
}

async function scaledPng(c: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  const scale = Math.min(1.6, 2060 / Math.max(c.width, c.height))
  small.width = Math.max(1, Math.round(c.width * scale))
  small.height = Math.max(1, Math.round(c.height * scale))
  small.getContext('2d')!.drawImage(c, 0, 0, small.width, small.height)
  const blob = await new Promise<Blob>((resolve, reject) =>
    small.toBlob((b) => (b ? resolve(b) : reject(new Error('无法读取截图。'))), 'image/png'),
  )
  return { image: new Uint8Array(await blob.arrayBuffer()), scale }
}

function sensitiveWords(data: OcrPage, scale: number, c: HTMLCanvasElement) {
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
