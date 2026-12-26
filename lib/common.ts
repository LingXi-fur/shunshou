export const tools = [
  'roster',
  'groups',
  'split',
  'compress',
  'stitch',
  'pdf',
  'diff',
  'pick',
  'collect',
  'mask',
  'time',
  'desk',
] as const
export type Tool = (typeof tools)[number]
export type Screen = Tool | 'home' | 'feedback' | 'privacy' | 'inbox' | 'try' | 'share'
export const rooms = [
  'diff',
  'pick',
  'collect',
  'time',
  'chat',
  'wall',
  'clip',
  'board',
  'todo',
] as const
export type Kind = (typeof rooms)[number]
export const titleOf: Record<Screen, string> = {
  home: '顺手铺',
  roster: '名单核对',
  groups: '抽签分组',
  split: 'AA 分账',
  compress: '图片压缩',
  stitch: '拼长图',
  pdf: '图片转 PDF',
  pick: '帮我选',
  diff: '版本对比',
  collect: '收齐了吗',
  time: '都有空吗',
  mask: '截图打码',
  desk: '临时小屋',
  feedback: '意见反馈',
  privacy: '使用与隐私',
  inbox: '反馈收件箱',
  try: '试用示例',
  share: '分享顺手铺',
}
export const roomName: Record<Kind, string> = {
  diff: '共享对比',
  pick: '帮我选',
  collect: '收齐了吗',
  time: '都有空吗',
  clip: '剪贴板',
  chat: '聊天室',
  wall: '留言墙',
  board: '白板',
  todo: '待办',
}
export const channelOf = (kind: Kind): Tool =>
  ['pick', 'diff', 'time', 'collect'].includes(kind) ? (kind as Tool) : 'desk'
export type Candidate = { label: string; image?: string }
export type Info = {
  options?: Candidate[]
  duel?: boolean
  blind?: boolean
  times?: number[]
  length?: number
  zone?: string
  anonymous?: boolean
  roster?: string[]
  accept?: string[]
  limit?: number
  total?: number
  due?: number
  rename?: boolean
  compare?: 'text' | 'images'
  sides?: [string, string]
}
export type Submission = {
  name?: string
  text?: string
  order?: number[]
  choice?: number
  grades?: number[]
  must?: boolean
  checked?: boolean
  path?: number[]
  color?: string
  weight?: number
  file?: string
  size?: number
  tag?: string
}
export type Item = { id: string; mine: boolean; data: Submission; posted: number }
export type Snapshot = {
  id: string
  kind: Kind
  title: string
  created: number
  expires: number
  closed: boolean
  admin: boolean
  invite?: string
  config: Info
  items: Item[]
  count: number
  revision?: string
  summary?: {
    time: number
    i: number
    yes: number
    maybe: number
    blocked: number
    no: number
    score: number
  }[]
  scores?: { i: number; score: number }[]
  comments?: string[]
}
export type Note = { id: string; tool: Screen; category: string; message: string; created: number }
export const HEX = /^[a-f0-9]{48}$/
export const CAP = /^([a-f0-9]{24})\.([a-f0-9]{48})$/
export const MB = 1024 * 1024
export const DAY = 86400000
export const formats = [
  'pdf',
  'docx',
  'xlsx',
  'pptx',
  'txt',
  'csv',
  'md',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'zip',
  'mp3',
  'mp4',
  'mov',
  'wav',
  'heic',
  'odt',
  'ods',
]
export const inks = ['#233047', '#f05b36', '#277575', '#5463db', '#e2aa25', '#c34180']
export function safeName(raw: string) {
  return raw
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/g, '_')
    .trim()
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '')
    .slice(-96)
}
export function ext(name: string) {
  return name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : ''
}
export function readSize(n: number) {
  return n >= MB ? (n / MB).toFixed(1) + ' MB' : n >= 1024 ? Math.ceil(n / 1024) + ' KB' : n + ' B'
}
export function describeDuration(ms: number) {
  return ms >= DAY
    ? Math.round(ms / DAY) + ' 天'
    : ms >= 3600000
      ? Math.round(ms / 3600000) + ' 小时'
      : Math.ceil(ms / 60000) + ' 分钟'
}
export function rid(bytes = 24) {
  const data = crypto.getRandomValues(new Uint8Array(bytes))
  return Array.from(data, (x) => x.toString(16).padStart(2, '0')).join('')
}
