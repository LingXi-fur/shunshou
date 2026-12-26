import type { LocalWebP } from './webp'
import { checkDimensions, checkImageHeader } from './image-header'
import { safeName } from './common'
import { findOverlap, type Strip } from './overlap'
import {
  arrange,
  cropRect,
  atMost,
  bytesLimit,
  dimensions,
  distinctName,
  paperLayout,
  rotated,
  targetSize,
  type Box,
  type Compression,
  type Format,
  type JoinOptions,
  type Paper,
  type Rect,
  type Source,
} from './image-plan'
import { photoPdf, type PdfImage } from './image-pdf'
export type Photo = Source & { id: string; file: File; thumb: string; position?: number }
export type Made = {
  blob: Blob
  name: string
  detail: string
  pages?: PdfImage[]
  thumb?: string
  original?: Photo
  size?: Box
}
type Progress = (label: string) => void
type Draw = CanvasRenderingContext2D
export const fileMime = { jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' }
const check = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('已取消', 'AbortError')
}
export function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) throw new Error('设备暂时无法绘制，请降低尺寸后重试。')
  g.imageSmoothingQuality = 'high'
  return g
}
// Use small independent rasters in the result list. Only the modal opens a full result.
function thumbnail(canvas: HTMLCanvasElement) {
  const small = atMost(canvas, 144)
  const g = surface(small.width, small.height)
  try {
    g.drawImage(canvas, 0, 0, small.width, small.height)
    return g.canvas.toDataURL('image/webp', 0.83)
  } finally {
    dispose(g)
  }
}
function dispose(ctx: Draw) {
  ctx.canvas.width = 0
  ctx.canvas.height = 0
}
export const full = (s: Box): Rect => ({ x: 0, y: 0, width: s.width, height: s.height })
export async function encode(canvas: HTMLCanvasElement, format: Format, quality = 0.93) {
  const mime = fileMime[format]
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality))
  if (!blob?.size) throw new Error('设备无法编码这张图片，请减少尺寸。')
  if (blob.type !== mime) throw new Error('浏览器不支持此输出格式，请换用 JPG 或 PNG。')
  return blob
}
async function withImage<T>(
  file: File,
  signal: AbortSignal,
  consume: (img: HTMLImageElement) => Promise<T> | T,
) {
  check(signal)
  const image = new Image(),
    url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode().catch(() => {
      throw new Error('图片无法打开，请使用正常的 JPG、PNG 或 WebP。')
    })
    check(signal)
    checkDimensions(image.naturalWidth, image.naturalHeight)
    return await consume(image)
  } finally {
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}
export async function inspectImage(file: File, signal: AbortSignal): Promise<Photo> {
  if (!file.size || file.size > bytesLimit) throw new Error('请使用非空且不超过 25 MB 的图片。')
  checkImageHeader(new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer()))
  return withImage(file, signal, (img) => {
    const size = { width: img.naturalWidth, height: img.naturalHeight }
    const small = atMost(size, 420)
    const ctx = surface(small.width, small.height)
    try {
      ctx.drawImage(img, 0, 0, small.width, small.height)
      const thumb = ctx.canvas.toDataURL('image/webp', 0.84)
      return { ...size, file, thumb, id: crypto.randomUUID(), turn: 0, start: 0, end: 0 }
    } finally {
      dispose(ctx)
    }
  })
}
export function draw(
  ctx: Draw,
  img: CanvasImageSource,
  src: Source,
  rect: Rect,
  crop = full(rotated(src)),
) {
  const size = rotated(src)
  ctx.save()
  ctx.beginPath()
  ctx.rect(rect.x, rect.y, rect.width, rect.height)
  ctx.clip()
  ctx.translate(rect.x, rect.y)
  ctx.scale(rect.width / crop.width, rect.height / crop.height)
  ctx.translate(size.width / 2 - crop.x, size.height / 2 - crop.y)
  ctx.rotate((src.turn * Math.PI) / 2)
  ctx.drawImage(img, -src.width / 2, -src.height / 2, src.width, src.height)
  ctx.restore()
}
export function fill(ctx: Draw, background: string) {
  if (background === 'clear') return
  ctx.save()
  ctx.resetTransform()
  ctx.fillStyle = background === 'dark' ? '#192641' : '#fff'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.restore()
}
export function fitted(
  ctx: Draw,
  img: CanvasImageSource,
  src: Photo,
  box: Box,
  policy: Compression['policy'],
  background: string,
) {
  fill(ctx, background)
  const r = rotated(src)
  if (policy === 'auto') {
    draw(ctx, img, src, full(box))
    return
  }
  const ratio = (policy === 'pad' ? Math.min : Math.max)(box.width / r.width, box.height / r.height)
  const width = r.width * ratio,
    height = r.height * ratio
  const ratioKept = policy === 'crop' ? (src.position ?? 50) / 100 : 0.5
  draw(ctx, img, src, {
    x: (box.width - width) * ratioKept,
    y: (box.height - height) * ratioKept,
    width,
    height,
  })
}
// Each trial is measured after the browser encoder finishes. A successful result is
// never above the requested byte cap, even if a browser ignores its quality hint.
async function limited(
  img: HTMLImageElement,
  src: Photo,
  initial: Box,
  format: Format,
  maxBytes: number,
  policy: Compression['policy'],
  signal: AbortSignal,
  highest = 0.94,
  preview = false,
  webp?: LocalWebP,
) {
  let box = initial
  for (let step = 0; step < 10; step++) {
    check(signal)
    const ctx = surface(box.width, box.height)
    try {
      fitted(ctx, img, src, box, policy, format === 'jpg' ? 'white' : 'clear')
      const trial = async (q: number) => {
        check(signal)
        const b = webp ? await webp.encode(ctx.canvas, q, signal) : await encode(ctx.canvas, format, q)
        check(signal)
        return b
      }
      const finish = (blob: Blob) => ({
        blob,
        ...box,
        thumb: preview ? thumbnail(ctx.canvas) : undefined,
      })
      const best = await trial(highest)
      if (!maxBytes || best.size <= maxBytes) return finish(best)
      let low = policy === 'auto' ? 0.5 : 0.15,
        high = highest
      let candidate = format === 'png' ? best : await trial(low)
      if (candidate.size <= maxBytes) {
        for (let n = 0; n < 6; n++) {
          const q = (low + high) / 2,
            other = await trial(q)
          if (other.size <= maxBytes) {
            candidate = other
            low = q
          } else high = q
        }
        return finish(candidate)
      }
      if (policy !== 'auto') throw new Error('指定像素下无法满足大小上限。请调高上限或选「自动缩小」。')
      const scale = Math.min(0.91, Math.sqrt(maxBytes / candidate.size) * 0.94)
      const edge = Math.floor(Math.max(box.width, box.height) * scale)
      if (edge < 1) break
      box = atMost(rotated(src), edge)
    } finally {
      dispose(ctx)
    }
  }
  throw new Error('无法满足大小上限，请调高上限或换用 JPG。')
}
export async function packPhoto(
  src: Photo,
  p: Compression,
  used: Set<string>,
  signal: AbortSignal,
  webp?: LocalWebP,
): Promise<Made> {
  const result = await withImage(src.file, signal, (img) =>
    limited(
      img,
      src,
      targetSize(rotated(src), p),
      p.format,
      p.kb * 1000,
      p.policy,
      signal,
      undefined,
      true,
      webp,
    ),
  )
  check(signal)
  const diff = 1 - result.blob.size / src.file.size
  const detail =
    dimensions(result) +
    ' px · ' +
    (diff >= 0 ? '减少 ' : '增加 ') +
    Math.round(Math.abs(diff) * 100) +
    '%'
  return {
    original: src,
    name: distinctName(safeName(src.file.name), p.format, used),
    blob: result.blob,
    thumb: result.thumb,
    detail,
    size: { width: result.width, height: result.height },
  }
}
export async function joinPictures(
  photos: Photo[],
  p: JoinOptions,
  signal: AbortSignal,
  progress: Progress,
): Promise<Made> {
  const plan = arrange(photos, p),
    ctx = surface(plan.width, plan.height)
  try {
    fill(ctx, p.format === 'jpg' && p.background === 'clear' ? 'white' : p.background)
    for (const [i, src] of photos.entries()) {
      progress('正在拼接 ' + (i + 1) + ' / ' + photos.length)
      const { dest, crop } = plan.panels[i]
      await withImage(src.file, signal, (img) => draw(ctx, img, src, dest, crop))
    }
    check(signal)
    const blob = await encode(ctx.canvas, p.format)
    check(signal)
    return {
      name: '顺手铺-拼图.' + p.format,
      thumb: thumbnail(ctx.canvas),
      blob,
      detail: dimensions(plan) + ' px · ' + photos.length + ' 张',
      size: { width: plan.width, height: plan.height },
    }
  } finally {
    dispose(ctx)
  }
}
export async function makePaper(
  photos: Photo[],
  p: Paper,
  signal: AbortSignal,
  progress: Progress,
): Promise<Made> {
  const [edge, quality] = { screen: [1200, 0.73], standard: [1920, 0.86], fine: [2880, 0.94] }[p.quality]
  const sheets: PdfImage[] = []
  let sum = 0
  const budget = p.kb ? Math.floor((p.kb * 1000 - 2048) / photos.length) - 1024 : 0
  if (p.kb && budget < 1500) throw new Error('页数过多，大小上限过低。请减少页数或调高上限。')
  for (const [i, src] of photos.entries()) {
    progress('处理第 ' + (i + 1) + ' / ' + photos.length + ' 页')
    const result = await withImage(src.file, signal, (img) =>
      limited(img, src, atMost(rotated(src), edge), 'jpg', budget, 'auto', signal, quality),
    )
    sum += result.blob.size
    if (sum > 80000000) throw new Error('PDF 超过 80 MB，请选择较低的画质或分批生成。')
    sheets.push({ ...result, ...paperLayout(result, p) })
  }
  check(signal)
  const blob = photoPdf(sheets)
  if (p.kb && blob.size > p.kb * 1000) throw new Error('PDF 超出上限，请调低画质或减少页数。')
  return {
    name: '顺手铺-图片.pdf',
    blob,
    detail: photos.length + ' 页 · ' + (p.size === 'a4' ? 'A4' : '跟随图片比例'),
    pages: sheets,
  }
}

async function strip(src: Photo, heightScale: number, signal: AbortSignal): Promise<Strip | null> {
  const crop = cropRect(src, false)
  const width = 96,
    height = Math.round((heightScale * crop.height) / crop.width)
  if (height < 38 || height > 4800) return null
  const ctx = surface(width, height)
  // High-quality resampling in WebKit applies a different filter to otherwise
  // identical regions near the two image boundaries. Keep the rows aligned.
  ctx.imageSmoothingQuality = 'low'
  try {
    fill(ctx, 'white')
    await withImage(src.file, signal, (img) => draw(ctx, img, src, { x: 0, y: 0, width, height }, crop))
    const rgba = ctx.getImageData(0, 0, width, height).data
    const pixels = new Uint8ClampedArray(width * height)
    for (let i = 0; i < pixels.length; i++)
      pixels[i] = rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114
    return { width, height, pixels }
  } finally {
    dispose(ctx)
  }
}
export async function detectSeams(sources: Photo[], signal: AbortSignal, progress: Progress) {
  let previous: Strip | null = null
  const changes: number[] = []
  // Keep one sample per source row for same-width screenshots. Normalize mixed
  // widths proportionally and limit the work for unusually tall captures.
  const crops = sources.map((photo) => cropRect(photo, false))
  const heightScale = Math.min(...crops.map((c) => Math.min(c.width, (4800 * c.width) / c.height)))
  for (const [i, src] of sources.entries()) {
    progress('检查重叠 ' + (i + 1) + ' / ' + sources.length)
    const next = await strip(src, heightScale, signal)
    const seam = previous && next ? findOverlap(previous, next) : null
    changes.push(next && seam ? Math.round((seam.rows * cropRect(src, false).height) / next.height) : 0)
    previous = next
    check(signal)
  }
  return changes
}
