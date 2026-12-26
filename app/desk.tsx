'use client'
import { useEffect, useLayoutEffect, useCallback, useRef, useState, type PointerEvent } from 'react'
import {
  Clipboard,
  MessagesSquare,
  StickyNote,
  Brush,
  ListChecks,
  FolderInput,
  Vote,
  Trash2,
  Undo2,
  Download,
  Plus,
  Send,
} from 'lucide-react'
import { inks, roomName, type Kind, type Submission } from '@/lib/common'
import { dateTime, fault, save } from '@/lib/client'
import { Copy, Create, Expiry, Notice, TaskTitle } from './ui'
import type { RoomProps } from './room'

const activities = [
  ['clip', Clipboard, '跨设备传文字'],
  ['chat', MessagesSquare, '发消息碰个头'],
  ['wall', StickyNote, '留一条匿名便签'],
  ['board', Brush, '一起画草图'],
  ['todo', ListChecks, '认领和勾选任务'],
  ['pick', Vote, '发起临时投票'],
  ['collect', FolderInput, '建个临时文件箱'],
] as const
export default function Desk() {
  const [kind, choose] = useState<Kind>('clip'),
    [title, t] = useState(''),
    [ttl, set] = useState(3600000)
  return (
    <div className="panel stack medium">
      <h2>想一起做什么？</h2>
      <div className="activity-list">
        {activities.map(([id, Icon, desc]) => {
          const content = (
            <>
              <Icon />
              <b>{roomName[id]}</b>
              <span className="muted small">{desc}</span>
            </>
          )
          return id === 'pick' || id === 'collect' ? (
            <a key={id} href={'/' + id + '?quick=1'}>
              {content}
            </a>
          ) : (
            <button key={id} aria-pressed={kind === id} onClick={() => choose(id)}>
              {content}
            </button>
          )
        })}
      </div>
      <div className="two">
        <TaskTitle
          value={title}
          change={t}
          label="小屋名称（选填）"
          placeholder={'临时' + roomName[kind]}
        />
        <Expiry value={ttl} change={set} short />
      </div>
      <Notice>持参与链接的人都可以查看内容和参与协作。请勿发送密码、验证码或隐私信息。</Notice>
      <Create
        job={{ kind, title: title.trim() || '临时' + roomName[kind], ttl, data: {} }}
        label={'创建' + roomName[kind]}
        why="到期停止访问，也能提前解散"
      />
    </div>
  )
}
function stroke(ctx: CanvasRenderingContext2D, v: Submission) {
  if (!v.path) return
  const p = v.path
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = v.color || inks[0]
  ctx.lineWidth = v.weight || 4
  ctx.beginPath()
  ctx.moveTo(p[0], p[1] * 0.6)
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1] * 0.6)
  ctx.stroke()
}
function Board({ room, add, edit, saving }: RoomProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ink, color] = useState(inks[0]),
    [brush, weight] = useState(4)
  const active = useRef<number | null>(null),
    points = useRef<number[]>([]),
    queued = useRef<Submission[]>([])
  const rows = useRef(room.items)
  const render = useCallback(() => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    for (const row of rows.current) stroke(ctx, row.data)
    for (const v of queued.current) stroke(ctx, v)
    if (points.current.length) stroke(ctx, { path: points.current, weight: brush, color: ink })
  }, [ink, brush])
  useLayoutEffect(() => {
    rows.current = room.items
    render()
  }, [room.items, render])
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n * 1000)))
    const x = clamp((e.clientX - rect.left) / rect.width),
      y = clamp((e.clientY - rect.top) / rect.height)
    const p = points.current
    if (p.length > 2 && p[p.length - 2] === x && p[p.length - 1] === y) return
    if (p.length >= 598) {
      const compact: number[] = []
      for (let i = 0; i < p.length; i += 4) compact.push(p[i], p[i + 1])
      points.current = compact
    }
    points.current.push(x, y)
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (room.closed || active.current !== null || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    active.current = e.pointerId
    points.current = []
    point(e)
    point(e)
    render()
  }
  async function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (active.current !== e.pointerId) return
    active.current = null
    const v = { color: ink, weight: brush, path: points.current }
    points.current = []
    queued.current.push(v)
    try {
      await add(v)
    } finally {
      queued.current = queued.current.filter((x) => x !== v)
      render()
    }
  }
  const recent = room.items.filter((i) => i.mine).at(-1)
  return (
    <section className="panel stack">
      <div className="row between">
        <div className="row">
          {inks.map((v, i) => (
            <button
              key={v}
              className="ink"
              style={{ background: v }}
              aria-label={['墨蓝', '朱红', '青绿', '蓝紫', '明黄', '玫红'][i]}
              aria-pressed={ink === v}
              onClick={() => color(v)}
              disabled={room.closed}
            />
          ))}
          <select
            className="weight"
            aria-label="笔画粗细"
            value={brush}
            onChange={(e) => weight(+e.target.value)}
          >
            {[2, 4, 8, 16, 26].map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
        </div>
        <div className="actions">
          <button
            className="btn"
            disabled={!recent || saving || room.closed}
            onClick={() => recent && edit('remove', recent.id)}
          >
            <Undo2 />
            撤回我的一笔
          </button>
          <button
            className="btn"
            onClick={() => canvas.current?.toBlob((b) => b && save(b, '白板.png'))}
          >
            <Download />
            下载画布
          </button>
        </div>
      </div>
      <canvas
        className="whiteboard"
        aria-label="共享绘画区域"
        width={1000}
        height={600}
        ref={canvas}
        onPointerDown={start}
        onPointerMove={(e) => {
          if (active.current !== e.pointerId) return
          const start = points.current.length
          point(e)
          if (points.current.length === start + 2 && start > 1)
            stroke(e.currentTarget.getContext('2d')!, {
              path: points.current.slice(-4),
              color: ink,
              weight: brush,
            })
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      />
      <span className="muted small">松开后同步笔画 · {room.items.length} / 400 笔</span>
    </section>
  )
}
export function DeskRoom(props: RoomProps) {
  const { room, saving, add, edit } = props
  const { kind } = room
  const [name, n] = useState(''),
    [text, set] = useState(''),
    [bad, err] = useState('')
  const last = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState<{ id: string; checked: boolean } | null>(null)
  async function toggle(id: string, checked: boolean) {
    setPending({ id, checked })
    try {
      await edit('toggle', id)
    } finally {
      setPending(null)
    }
  }
  const todo = kind === 'todo',
    clip = kind === 'clip',
    chat = kind === 'chat',
    wall = kind === 'wall'
  const limit = clip ? 16000 : todo ? 240 : 1200
  const rows = todo
    ? [...room.items].sort((a, b) => Number(a.data.checked) - Number(b.data.checked))
    : chat
      ? room.items
      : [...room.items].reverse()
  useEffect(() => {
    if (chat && last.current) last.current.scrollTop = last.current.scrollHeight
  }, [chat, room.count])
  if (kind === 'board') return <Board {...props} />
  async function submit() {
    if (!text.trim() || saving) return
    const v = text
    if (await add({ text: v, name: !clip && !wall ? name.trim() : undefined }))
      set((cur) => (cur === v ? '' : cur))
  }
  const form = !room.closed ? (
    <div className="stack tight">
      <div className="row between">
        <h2>{clip ? '同步文字' : todo ? '新增待办' : chat ? '发送消息' : '匿名留言'}</h2>
        {(chat || todo) && (
          <div className="sender">
            <input
              placeholder={chat ? '昵称（选填）' : '负责人（选填）'}
              aria-label={chat ? '昵称' : '负责人'}
              maxLength={24}
              value={name}
              onChange={(e) => n(e.target.value)}
            />
          </div>
        )}
      </div>
      <textarea
        rows={clip ? 6 : todo ? 2 : 3}
        value={text}
        maxLength={limit}
        aria-label="内容"
        placeholder={
          clip
            ? '粘贴要在另一台设备打开的文字'
            : todo
              ? '输入下一项要做的事'
              : chat
                ? '输入消息，按 ⌘ / Ctrl + Enter 发送'
                : '写一条想留给大家的便签'
        }
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault()
            void submit()
          }
        }}
      />
      <div className="row between">
        <span className="muted small">
          {text.length} / {limit}
        </span>
        <div className="actions">
          {clip && (
            <button
              className="btn"
              onClick={async () => {
                try {
                  const t = await navigator.clipboard.readText()
                  if (t.length > limit) throw new Error('文字过长，请分段粘贴。')
                  set(t)
                  err('')
                } catch (e) {
                  err(e instanceof DOMException ? '请在文本框中手动粘贴。' : fault(e))
                }
              }}
            >
              从剪贴板粘贴
            </button>
          )}
          <button className="btn primary" onClick={submit} disabled={saving || !text.trim()}>
            {todo ? <Plus /> : <Send />}
            {clip ? '同步到小屋' : todo ? '添加待办' : chat ? '发送' : '发布便签'}
          </button>
        </div>
      </div>
      <Notice bad>{bad}</Notice>
    </div>
  ) : null
  return (
    <div className="panel stack medium full">
      {!chat && form}
      <div className="row between">
        <b>
          {todo
            ? '已完成 ' + room.items.filter((i) => i.data.checked).length + ' / ' + room.count
            : room.count + ' 条' + (clip ? '文字' : chat ? '消息' : '便签')}
        </b>
        {clip && <span className="small muted">保留至房间到期，最多 24 条</span>}
      </div>
      <div className={wall ? 'wall-grid' : chat ? 'chat-stream' : 'stack tight'} ref={last}>
        {!rows.length && <div className="empty dashed">还没有内容，发出第一条吧。</div>}
        {rows.map((i) => (
          <div
            key={i.id}
            className={'entry ' + (wall ? 'sticky' : chat ? (i.mine ? 'bubble mine' : 'bubble') : '')}
          >
            {todo ? (
              <label className={'check grow' + (i.data.checked ? ' strike' : '')}>
                <input
                  type="checkbox"
                  checked={pending?.id === i.id ? pending.checked : !!i.data.checked}
                  disabled={saving || room.closed}
                  onChange={(e) => toggle(i.id, e.target.checked)}
                />
                <span>
                  {i.data.text}
                  {i.data.name && <span className="muted small"> · {i.data.name}</span>}
                </span>
              </label>
            ) : (
              <p className="pre">{i.data.text}</p>
            )}
            <div className="row between">
              {!todo && (
                <span className="small muted">
                  {chat ? (i.data.name || '访客') + (i.mine ? '（我）' : '') + ' · ' : ''}
                  {dateTime(i.posted)}
                </span>
              )}
              <div className="actions">
                {clip && <Copy value={i.data.text || ''} />}
                {(room.admin || i.mine) && !room.closed && (
                  <button
                    className="icon"
                    aria-label="删除这条内容"
                    onClick={() => edit('remove', i.id)}
                    disabled={saving}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {chat && form}
    </div>
  )
}
