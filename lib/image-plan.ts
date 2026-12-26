export const imageModes = ['compress', 'stitch', 'pdf'] as const
export type ImageMode = (typeof imageModes)[number]
export const isImageMode = (v: unknown): v is ImageMode => imageModes.includes(v as ImageMode)
export type Format = 'jpg' | 'webp' | 'png'
export type Box = { width: number; height: number }
export type Rect = Box & { x: number; y: number }
export type Source = Box & { turn: number; start: number; end: number }
export type SizePolicy = 'auto' | 'pad' | 'crop'
export type Compression = {
  kb: number
  format: Format
  policy: SizePolicy
  width: number
  height: number
  edge: number
}
export type JoinOptions = {
  horizontal: boolean
  edge: number
  gap: number
  background: 'white' | 'dark' | 'clear'
  format: 'jpg' | 'png'
}
export type Paper = {
  size: 'a4' | 'image'
  orientation: 'auto' | 'portrait' | 'landscape'
  margin: number
  quality: 'screen' | 'standard' | 'fine'
  kb: number
}
export const bytesLimit = 25 * 1024 * 1024
export const batchLimit = 120 * 1024 * 1024
export const maxPictures = 24
export const maxOutput = 12000000
const maxLength = 14500
export function printBytes(n: number) {
  if (n >= 1000000) return +(n / 1000000).toFixed(2) + ' MB'
  if (n >= 1000) return +(n / 1000).toFixed(1) + ' KB'
  return n + ' B'
}
export const dimensions = ({ width, height }: Box) => width + ' × ' + height
export function rotated(src: Source): Box {
  return src.turn % 2
    ? { width: src.height, height: src.width }
    : { width: src.width, height: src.height }
}
export function atMost(shape: Box, bound: number): Box {
  const r = Math.min(
    1,
    bound / Math.max(shape.width, shape.height),
    Math.sqrt(maxOutput / (shape.width * shape.height)),
  )
  return {
    width: Math.max(1, Math.floor(shape.width * r)),
    height: Math.max(1, Math.floor(shape.height * r)),
  }
}
export function targetSize(src: Box, p: Compression): Box {
  if (p.policy === 'auto') return atMost(src, p.edge)
  return { width: p.width, height: p.height }
}
export const compressDefault: Compression = {
  kb: 200,
  format: 'jpg',
  policy: 'auto',
  width: 480,
  height: 640,
  edge: 2560,
}
export const joinDefault: JoinOptions = {
  horizontal: false,
  edge: 1080,
  gap: 0,
  background: 'white',
  format: 'png',
}
export const paperDefault: Paper = {
  size: 'a4',
  orientation: 'auto',
  margin: 10,
  quality: 'standard',
  kb: 0,
}
export function integer(n: number, lo: number, hi: number) {
  return Number.isInteger(n) && n >= lo && n <= hi
}
export function problem(mode: ImageMode, c: Compression, j: JoinOptions, p: Paper) {
  if (mode === 'compress') {
    if (!integer(c.kb, 1, 25000)) return '请填写 1 至 25000 之间的整数作为每张图片的 KB 上限。'
    if (c.policy !== 'auto') {
      if (!integer(c.width, 1, 4096) || !integer(c.height, 1, 4096))
        return '请填写 1 至 4096 之间的整数像素。'
      if (c.width * c.height > maxOutput) return '请将指定尺寸控制在 1200 万像素内。'
    } else if (!integer(c.edge, 32, 4096)) return '最长边需在 32 至 4096 像素之间。'
  }
  if (mode === 'stitch') {
    if (!integer(j.edge, 32, 4096)) return '拼接尺寸需在 32 至 4096 像素之间。'
    if (!integer(j.gap, 0, 200)) return '间距需在 0 至 200 像素之间。'
  }
  if (mode === 'pdf' && (!integer(p.margin, 0, 40) || !integer(p.kb, 0, 80000)))
    return '请检查页边距和文件大小设置。'
  return ''
}
export function compressionFrom(search: string): Compression {
  const q = new URLSearchParams(search)
  const bounded = (name: string, fallback: number, min: number, max: number) => {
    const n = Number(q.get(name))
    return integer(n, min, max) ? n : fallback
  }
  const fmt = q.get('format')
  const policy = q.get('fit')
  return {
    kb: bounded('kb', 200, 1, 25000),
    edge: bounded('edge', 2560, 32, 4096),
    width: bounded('w', 480, 1, 4096),
    height: bounded('h', 640, 1, 4096),
    format: fmt === 'webp' || fmt === 'png' ? fmt : 'jpg',
    policy: policy === 'pad' || policy === 'crop' ? policy : 'auto',
  }
}
export function compressionLink(source: string, p: Compression) {
  const url = new URL(source)
  const onPages = url.hash === '#compress'
  const q = new URLSearchParams({ kb: String(p.kb), format: p.format })
  if (p.policy === 'auto') q.set('edge', String(p.edge))
  else {
    q.set('fit', p.policy)
    q.set('w', String(p.width))
    q.set('h', String(p.height))
  }
  return (
    url.origin +
    (onPages ? url.pathname : '/compress') +
    '?' +
    q.toString() +
    (onPages ? '#compress' : '')
  )
}
export function cropRect(src: Source, horizontal: boolean): Rect {
  const size = rotated(src)
  const extent = horizontal ? size.width : size.height
  const prior = Math.min(extent - 1, Math.max(0, src.start))
  const span = Math.max(1, extent - prior - Math.max(0, src.end))
  return horizontal
    ? { x: prior, y: 0, width: span, height: size.height }
    : { x: 0, y: prior, width: size.width, height: span }
}
export function arrange(sources: Source[], spec: JoinOptions) {
  if (!sources.length) throw new Error('请先添加图片。')
  const crops = sources.map((s) => cropRect(s, spec.horizontal))
  const lengths = crops.map((c) => (spec.horizontal ? c.width / c.height : c.height / c.width))
  // Round each panel before accepting the layout, including the minimum one-pixel panels.
  function attempt(edge: number) {
    const gap = Math.round((spec.gap * edge) / spec.edge)
    let pos = 0
    const panels = crops.map((crop, i) => {
      const span = Math.max(1, Math.round(lengths[i] * edge))
      const dest = spec.horizontal
        ? { x: pos, y: 0, width: span, height: edge }
        : { x: 0, y: pos, width: edge, height: span }
      pos += span + (i + 1 < crops.length ? gap : 0)
      return { crop, dest }
    })
    return {
      edge,
      gap,
      panels,
      width: spec.horizontal ? pos : edge,
      height: spec.horizontal ? edge : pos,
    }
  }
  let lo = 1,
    hi = spec.edge,
    best: ReturnType<typeof attempt> | undefined
  while (lo <= hi) {
    const v = (lo + hi) >> 1
    const a = attempt(v)
    if (Math.max(a.width, a.height) <= maxLength && a.width * a.height <= maxOutput) {
      best = a
      lo = v + 1
    } else hi = v - 1
  }
  if (!best || best.edge < Math.min(32, spec.edge))
    throw new Error('拼接后图片过长，请减少张数或裁去多余部分。')
  return best
}
export function paperLayout(src: Box, options: Paper) {
  const landscape =
    options.orientation === 'landscape' || (options.orientation === 'auto' && src.width > src.height)
  const pt = 72 / 25.4
  const a4 = { width: (landscape ? 297 : 210) * pt, height: (landscape ? 210 : 297) * pt }
  if (options.size === 'image') {
    const ratio = Math.min(1, 842 / Math.max(src.width, src.height))
    const page = { width: Math.max(1, src.width * ratio), height: Math.max(1, src.height * ratio) }
    return { page, dest: { ...page, x: 0, y: 0 } }
  }
  const m = options.margin * pt
  const scale = Math.min((a4.width - 2 * m) / src.width, (a4.height - 2 * m) / src.height)
  const width = src.width * scale,
    height = src.height * scale
  return { page: a4, dest: { width, height, x: (a4.width - width) / 2, y: (a4.height - height) / 2 } }
}
export function distinctName(base: string, format: Format, used: Set<string>) {
  const stem =
    base
      .replace(/\.[^.]*$/, '')
      .trim()
      .slice(0, 72) || '图片'
  let name = stem + '-处理后.' + format
  let suffix = 2
  while (used.has(name.toLowerCase())) name = stem + '-处理后-' + suffix++ + '.' + format
  used.add(name.toLowerCase())
  return name
}
