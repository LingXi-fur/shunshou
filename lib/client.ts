import { CAP, HEX, rid, channelOf, type Info, type Kind, type Tool } from './common'
export type Job = { kind: Kind; title: string; ttl: number; data: Info }
export type Visit = { kind: Kind; key: string; title: string; expires: number; admin: boolean }
export type RemoteResult = { key: string; invite: string; expires: number }
const transient = new Map<string, string>()
export const remember = {
  get(name: string) {
    try {
      return localStorage.getItem('ss2.' + name) ?? transient.get(name) ?? ''
    } catch {
      return transient.get(name) ?? ''
    }
  },
  set(name: string, v: string) {
    transient.set(name, v)
    try {
      localStorage.setItem('ss2.' + name, v)
      return true
    } catch {
      return false
    }
  },
}
export function recent(): Visit[] {
  try {
    const v = JSON.parse(remember.get('recent') || '[]')
    return Array.isArray(v)
      ? v.filter(
          (e) =>
            e &&
            typeof e.title === 'string' &&
            CAP.test(e.key) &&
            Number.isFinite(e.expires) &&
            e.expires > Date.now(),
        )
      : []
  } catch {
    return []
  }
}
export function track(v: Visit) {
  const list = recent()
  const id = v.key.split('.')[0]
  if (!v.admin && list.some((o) => o.admin && o.key.startsWith(id + '.'))) return
  remember.set(
    'recent',
    JSON.stringify([v, ...list.filter((o) => !o.key.startsWith(id + '.'))].slice(0, 20)),
  )
}
export function forget(key: string) {
  const id = key.split('.')[0]
  remember.set('recent', JSON.stringify(recent().filter((o) => !o.key.startsWith(id + '.'))))
}
export function visitor(key: string) {
  const name = 'client-' + key.split('.')[0]
  let code = remember.get(name)
  if (!HEX.test(code)) {
    code = rid()
    remember.set(name, code)
  }
  return code
}
export function urlFor(kind: Kind, key: string) {
  return location.origin + '/' + channelOf(kind) + '#r=' + key
}
export function currentKey() {
  return new URLSearchParams(location.hash.slice(1)).get('r') || ''
}
export function feedbackLink(tool: Tool | 'home') {
  return '/feedback?tool=' + tool
}
export function fault(e: unknown) {
  return e instanceof Error ? e.message : '未能完成，请稍后再试。'
}
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}
export async function request<T = unknown>(dto: Record<string, unknown>, file?: Blob): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), file ? 120000 : 35000)
  try {
    const data = JSON.stringify(dto)
    const headers: Record<string, string> = {
      'X-Shunshou': '1',
      'Content-Type': file ? 'application/octet-stream' : 'application/json',
    }
    if (file) headers['X-Meta'] = encodeURIComponent(data)
    const response = await fetch(file ? '/api/upload' : '/api/v1', {
      method: 'POST',
      headers,
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      body: file || data,
      signal: controller.signal,
    })
    if (!response.ok) {
      const hint = (await response.json().catch(() => ({}))) as { message?: string }
      throw new ApiError(hint.message || '服务暂时不可用，请稍后再试。', response.status)
    }
    if (dto.op === 'download') return (await response.blob()) as T
    return await response.json()
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError('连接中断，请刷新确认状态后再试。', 0)
  } finally {
    clearTimeout(timeout)
  }
}
export async function create(job: Job) {
  const result = await request<RemoteResult>({ ...job, op: 'create' })
  track({ key: result.key, expires: result.expires, kind: job.kind, title: job.title, admin: true })
  const link = urlFor(job.kind, result.key)
  location.assign(link)
}
export function dateTime(value: number, zone?: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone,
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(value)
}
export async function copy(value: string) {
  if (!value) throw new Error('内容为空。')
  try {
    await navigator.clipboard.writeText(value)
    return
  } catch {}
  const node = document.createElement('textarea')
  node.value = value
  node.style.position = 'fixed'
  node.style.opacity = '0'
  document.body.appendChild(node)
  node.select()
  try {
    if (!document.execCommand('copy')) throw new Error('请长按或选中内容后复制。')
  } finally {
    node.remove()
  }
}
export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export async function canvasOf(file: Blob, limit = 3800) {
  if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('请选择 25 MB 内的图片。')
  const img = new Image()
  const url = URL.createObjectURL(file)
  try {
    img.src = url
    await img.decode().catch(() => {
      throw new Error('图片解码失败，请使用 JPG、PNG 或 WebP。')
    })
    if (img.naturalWidth * img.naturalHeight > 66000000) throw new Error('图片分辨率过高，请先缩小图片。')
    const ratio = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * ratio))
    c.height = Math.max(1, Math.round(img.naturalHeight * ratio))
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function compress(file: Blob, max = 780, bytes = 78000) {
  const canvas = await canvasOf(file, max)
  for (let i = 0; i < 6; i++) {
    const data = canvas.toDataURL('image/jpeg', 0.87 - i * 0.09)
    if (data.length < bytes) return data
  }
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.round(canvas.width * 0.55))
  small.height = Math.max(1, Math.round(canvas.height * 0.55))
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
  const url = small.toDataURL('image/jpeg', 0.55)
  if (url.length > bytes) throw new Error('图片太复杂，请适当缩小。')
  return url
}
export async function zip(files: { name: string; blob: Blob }[], name: string) {
  if (!files.length) throw new Error('没有可下载的文件。')
  const { zipSync } = await import('fflate')
  const map: Record<string, Uint8Array> = Object.create(null)
  for (const f of files) {
    let path = f.name,
      k = 2
    while (Object.hasOwn(map, path)) path = String(k++) + '_' + f.name
    map[path] = new Uint8Array(await f.blob.arrayBuffer())
  }
  const bytes = zipSync(map, { level: 0 })
  save(new Blob([bytes as BlobPart], { type: 'application/zip' }), name + '.zip')
}
