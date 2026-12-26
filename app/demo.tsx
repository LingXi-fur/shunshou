'use client'
import { lazy, useEffect, useState } from 'react'
import { ArrowRight, RefreshCw, FlaskConical } from 'lucide-react'
import { DAY, titleOf, tools, type Tool, type Item, type Snapshot, type Submission } from '@/lib/common'
import { hosted } from '@/lib/catalog'
import { Notice, Spinner, useBrowserReady } from './ui'
import { isImageMode } from '@/lib/image-plan'
import type { RoomProps } from './room'

const PickRoom = lazy(() => import('./pick').then((m) => ({ default: m.PickRoom })))
const TimeRoom = lazy(() => import('./time').then((m) => ({ default: m.TimeRoom })))
const DropRoom = lazy(() => import('./collect').then((m) => ({ default: m.DropRoom })))
const DeskRoom = lazy(() => import('./desk').then((m) => ({ default: m.DeskRoom })))
const SharedDiff = lazy(() => import('./compare').then((m) => ({ default: m.SharedDiff })))
const Mask = lazy(() => import('./mask'))
const Pictures = lazy(() => import('./pictures'))
const Organize = lazy(() => import('./organize'))
const Split = lazy(() => import('./split'))

const instructions: Record<Tool, [string, string, string]> = {
  roster: [
    '作业收齐了吗？',
    '有一份文件里写了两个人的名字。点「确认归属」，核对后试着复制缺交提醒。',
    '核对自己的名单',
  ],
  groups: ['八个人分两组', '可以指定组长、手动交换成员，也可以切到不重复抽签。', '用自己的名单'],
  split: [
    '周末出游怎么算？',
    '四个人一起吃饭，三个人打了车。试着登记一笔已转账，看看余额。',
    '新建账本',
  ],
  compress: ['上传限制 100 KB', '用三张明信片试试大小上限，下载后比较画质。', '压缩自己的图片'],
  stitch: ['拼一张旅行长图', '调整顺序和间距，选择横排或竖排。', '拼接自己的图片'],
  pdf: ['明信片合集', '试试逐页自动横竖排版，生成一份 PDF。', '制作自己的 PDF'],
  pick: ['周末去哪儿玩？', '三位朋友已经选好了。投一票，再看看结果和留言。', '发起投票'],
  time: ['一起吃顿饭', '选出你的空闲时段，看看大家何时最方便。', '创建时间表'],
  collect: ['摄影课 · 本周拍摄计划', '模拟补交，核对名单，再打包下载已收到的示例文件。', '创建收集箱'],
  desk: ['野餐准备清单', '勾选物品、分配负责人，或切到白板试画一笔。', '新建小屋'],
  diff: ['集合通知改了哪里？', '切换左右对比和合并查看，也能导出改动清单。', '对比自己的文件'],
  mask: ['分享前遮住隐私', '用虚构的联系卡试试自动识别，再手动画框补漏。', '处理自己的截图'],
}
const order: Tool[] = [
  'roster',
  'groups',
  'split',
  'pick',
  'diff',
  'mask',
  'time',
  'collect',
  'desk',
  'compress',
  'stitch',
  'pdf',
]
const roster = ['小林', '小乔', '小夏', '小安']
const sampleContent = ['清晨的街道', '下雨的公园', '发光的橱窗', '路边的小猫']
const exampleFile = (n: number) =>
  new Blob(['拍摄计划（演示）\n' + roster[n] + ' · ' + sampleContent[n] + '\n'], {
    type: 'text/plain;charset=utf-8',
  })
function sampleItem(data: Submission, index: number, mine = false): Item {
  return { id: 'demo-' + index, data, mine, posted: Date.now() - 60000 * (4 - index) }
}
function filesFor(n: number) {
  return sampleItem({ name: roster[n], file: roster[n] + '_拍摄计划.txt', size: exampleFile(n).size }, n)
}
function seed(tool: Tool): Snapshot {
  const now = Date.now()
  const r: Snapshot = {
    id: 'local-demo',
    kind: 'todo',
    title: instructions[tool][0],
    created: now,
    expires: now + DAY,
    closed: false,
    admin: false,
    items: [],
    count: 0,
    config: {},
  }
  if (tool === 'pick') {
    r.kind = 'pick'
    r.config = {
      blind: true,
      options: ['去海边看日落', '逛美术馆', '公园野餐'].map((label) => ({ label })),
    }
    r.items = [
      sampleItem({ choice: 0, text: '带上相机！' }, 0),
      sampleItem({ choice: 2 }, 1),
      sampleItem({ choice: 0 }, 2),
    ]
  } else if (tool === 'time') {
    r.kind = 'time'
    const times = [1, 2, 3].map((n) => {
      const next = new Date(now)
      next.setDate(next.getDate() + n)
      next.setHours(18, 30, 0, 0)
      return +next
    })
    r.config = {
      times,
      length: 90,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      anonymous: true,
    }
    r.items = [sampleItem({ grades: [2, 0, 2], must: true }, 0), sampleItem({ grades: [1, 2, 2] }, 1)]
  } else if (tool === 'collect') {
    r.kind = 'collect'
    r.admin = true
    r.config = { roster, limit: 10, accept: ['txt'], rename: true }
    r.items = [filesFor(0), filesFor(1)]
  } else if (tool === 'desk') {
    r.admin = true
    r.items = [
      sampleItem({ text: '铺好野餐垫', name: '小林', checked: true }, 0),
      sampleItem({ text: '准备三明治', name: '小夏' }, 1),
      sampleItem({ text: '带上飞盘' }, 2),
    ]
  } else if (tool === 'diff') {
    r.kind = 'diff'
    r.config = {
      compare: 'text',
      sides: [
        '周六下午 14:00 在东门集合。\n请在周四前报名。\n现场提供饮用水。',
        '周日下午 15:30 在南门集合。\n请在周五前报名。\n现场提供饮用水，请自备水杯。',
      ],
    }
  }
  return { ...r, count: r.items.length }
}
function SampleMask() {
  const [image, ready] = useState<HTMLCanvasElement | null>(null)
  const [err, error] = useState('')
  useEffect(() => {
    let mounted = true
    async function draw() {
      const qr = await import('qrcode')
      const code = await qr.toCanvas(hosted + '/', { width: 238, margin: 3 })
      const c = document.createElement('canvas')
      c.width = 960
      c.height = 476
      const g = c.getContext('2d')!
      g.fillStyle = '#f0f4ff'
      g.fillRect(0, 0, c.width, c.height)
      g.fillStyle = '#fff'
      g.fillRect(24, 24, 912, 428)
      g.fillStyle = '#20315b'
      g.font = 'bold 40px sans-serif'
      g.fillText('周末摄影课 · 联系卡', 66, 107)
      g.fillStyle = '#1b2444'
      g.font = '37px Arial, sans-serif'
      g.fillText('138 0013 8000', 66, 202)
      g.fillText('demo@example.org', 66, 273)
      g.fillStyle = '#405b91'
      g.font = '27px sans-serif'
      g.fillText('练习素材 · 信息为虚构示例', 66, 389)
      g.drawImage(code, 640, 127)
      if (mounted) ready(c)
    }
    draw().catch(() => error('示例图片加载失败，请刷新后再试。'))
    return () => {
      mounted = false
    }
  }, [])
  return image ? <Mask example={image} /> : err ? <Notice bad>{err}</Notice> : <Spinner />
}
function Session({ tool }: { tool: Tool }) {
  const [room, setRoom] = useState(() => seed(tool))
  const [board, paint] = useState<Snapshot>(() => ({
    ...seed('desk'),
    kind: 'board',
    items: [],
    count: 0,
  }))
  const [draw, switchMode] = useState(false)
  const active = draw ? board : room
  const update = draw ? paint : setRoom
  const change = (edit: (rows: Item[]) => Item[]) =>
    update((previous) => {
      const items = edit(previous.items)
      return { ...previous, items, count: items.length }
    })
  const props: RoomProps = {
    room: active,
    saving: false,
    add: async (data) => {
      const id = crypto.randomUUID()
      const incoming: Item = { id, data, mine: true, posted: Date.now() }
      change((rows) => [
        ...(tool === 'pick' || tool === 'time' ? rows.filter((i) => !i.mine) : rows),
        incoming,
      ])
      return true
    },
    edit: async (op, id) => {
      change((rows) =>
        op === 'remove'
          ? rows.filter((i) => i.id !== id)
          : rows.map((i) => (i.id === id ? { ...i, data: { ...i.data, checked: !i.data.checked } } : i)),
      )
      return true
    },
    download: async (id) => exampleFile(Number(id.split('-')[1])),
  }
  if (tool === 'roster' || tool === 'groups') return <Organize mode={tool} example />
  if (tool === 'split') return <Split example />
  if (isImageMode(tool)) return <Pictures mode={tool} example />
  if (tool === 'diff') return <SharedDiff room={room} />
  if (tool === 'mask') return <SampleMask />
  if (tool === 'pick') return <PickRoom {...props} />
  if (tool === 'time') return <TimeRoom {...props} />
  if (tool === 'collect') {
    const next = roster.findIndex((name) => !room.items.some((it) => it.data.name === name))
    return (
      <div className="stack">
        {next >= 0 && (
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                const item = filesFor(next)
                change((rows) => (rows.some((r) => r.id === item.id) ? rows : [...rows, item]))
              }}
            >
              模拟{roster[next]}补交
            </button>
            <span className="small muted">下载的是虚构的示例文本。</span>
          </div>
        )}
        <DropRoom {...props} />
      </div>
    )
  }
  return (
    <div className="stack">
      <div className="tabs">
        <button aria-pressed={!draw} onClick={() => switchMode(false)}>
          待办
        </button>
        <button aria-pressed={draw} onClick={() => switchMode(true)}>
          白板
        </button>
      </div>
      <DeskRoom key={active.kind} {...props} />
    </div>
  )
}
export default function Demo() {
  const [round, renew] = useState(0)
  const ready = useBrowserReady()
  if (!ready) return <Spinner />
  const requested = new URLSearchParams(location.search).get('tool') as Tool
  const tool: Tool = tools.includes(requested) ? requested : 'pick'
  const [title, detail, cta] = instructions[tool]
  return (
    <div className="stack">
      <div className="row between">
        <h1>试用示例</h1>
        <span className="tag muted small">
          <FlaskConical size={17} />
          仅在本页演示，不上传、不建房间
        </span>
      </div>
      <nav className="demo-nav" aria-label="切换示例">
        {order.map((t) => (
          <a href={'/try?tool=' + t} key={t} aria-current={t === tool ? 'page' : undefined}>
            {titleOf[t]}
          </a>
        ))}
      </nav>
      <div className="demo-summary">
        <div className="stack tight">
          <h2>{title}</h2>
          <p className="small muted">{detail}</p>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => renew((v) => v + 1)}>
            <RefreshCw />
            重置示例
          </button>
          <a className="btn primary" href={'/' + tool}>
            {cta}
            <ArrowRight />
          </a>
        </div>
      </div>
      <Session tool={tool} key={tool + '-' + round} />
      <div className="row between muted small">
        <span>切换示例或离开页面后，演示内容会清空。</span>
        <a className="text-link" href={'/feedback?tool=' + tool}>
          这个示例好用吗？
        </a>
      </div>
    </div>
  )
}
