'use client'
import { lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Clock3, LockKeyhole, RefreshCw, Settings2, Share2, Trash2, Unlock, X } from 'lucide-react'
import {
  CAP,
  channelOf,
  roomName,
  titleOf,
  type Snapshot,
  type Submission,
  type Tool,
} from '@/lib/common'
import { ApiError, dateTime, fault, forget, request, track, urlFor, visitor } from '@/lib/client'
import { Confirm, Copy, Modal, Notice, Spinner, useDeadline } from './ui'

const PickRoom = lazy(() => import('./pick').then((m) => ({ default: m.PickRoom })))
const TimeRoom = lazy(() => import('./time').then((m) => ({ default: m.TimeRoom })))
const DropRoom = lazy(() => import('./collect').then((m) => ({ default: m.DropRoom })))
const DeskRoom = lazy(() => import('./desk').then((m) => ({ default: m.DeskRoom })))
const SharedDiff = lazy(() => import('./compare').then((m) => ({ default: m.SharedDiff })))

export type RoomProps = {
  room: Snapshot
  add: (data: Submission, file?: File) => Promise<boolean>
  edit: (op: 'remove' | 'toggle', item: string) => Promise<boolean>
  download: (id: string) => Promise<Blob>
  saving: boolean
}
function Sharing({ room, access, close }: { room: Snapshot; access: string; close: () => void }) {
  const link = urlFor(room.kind, room.invite || access)
  const [qr, setQr] = useState(''),
    [bad, setBad] = useState('')
  useEffect(() => {
    import('qrcode')
      .then((m) => m.toDataURL(link, { width: 230, margin: 3, color: { dark: '#192944' } }))
      .then(setQr)
      .catch(() => setBad('二维码生成失败，请复制链接。'))
  }, [link])
  return (
    <Modal title={room.kind === 'diff' ? '分享只读对比' : '邀请参与'} close={close}>
      <p>
        拿到这条链接的人可以
        {room.kind === 'collect'
          ? '提交文件，但看不到其他人的文件或名单。'
          : room.kind === 'diff'
            ? '看到这份对比。'
            : '加入房间，请只分享给你信任的人。'}
      </p>
      <div className="qr">
        {qr ? <img src={qr} alt="参与链接二维码" width="194" height="194" /> : bad || <Spinner />}
      </div>
      <label className="field">
        参与链接
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <Copy className="btn primary" value={link} label="复制参与链接" />
      <div className="row between">
        <span className="small muted">{dateTime(room.expires)} 到期</span>
        <Copy
          value={room.title + ' · ' + roomName[room.kind] + ' ' + link}
          label="复制邀请文字"
          className="text-link small"
        />
      </div>
    </Modal>
  )
}
export default function Room({ access, tool }: { access: string; tool: Tool }) {
  const [room, setRoom] = useState<Snapshot | null>(null),
    [busy, setBusy] = useState(0),
    [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(''),
    [offline, setOffline] = useState(''),
    [fatal, setFatal] = useState('')
  const [modal, setModal] = useState<'share' | 'manage' | 'delete' | ''>('')
  const [last, setLast] = useState('')
  const old = useDeadline(room?.expires) === 'expired'
  const client = useRef(''),
    seq = useRef(0),
    revision = useRef(''),
    mounted = useRef(true)
  const refresh = useCallback(
    async (force = false) => {
      if (!CAP.test(access)) {
        setFatal('房间链接不完整，请重新打开分享链接。')
        return
      }
      const tick = ++seq.current
      if (force) setRefreshing(true)
      try {
        const r = await request<Snapshot | { unchanged: true }>({
          op: 'read',
          key: access,
          client: client.current,
          revision: force ? undefined : revision.current,
        })
        if (tick !== seq.current || !mounted.current) return
        setOffline('')
        setLast(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
        if ('unchanged' in r) return
        if (channelOf(r.kind) !== tool) {
          setFatal('链接和工具不匹配，请确认地址完整。')
          return
        }
        revision.current = r.revision || ''
        setRoom(r)
        track({ kind: r.kind, title: r.title, admin: r.admin, key: access, expires: r.expires })
      } catch (e) {
        if (tick !== seq.current || !mounted.current) return
        if (e instanceof ApiError && [403, 404, 410].includes(e.status)) {
          setFatal(fault(e))
          forget(access)
          setRoom(null)
        } else setOffline(fault(e))
      } finally {
        if (mounted.current && force) setRefreshing(false)
      }
    },
    [access, tool],
  )
  useEffect(() => {
    mounted.current = true
    client.current = visitor(access)
    let current = true
    queueMicrotask(() => {
      if (current) void refresh()
    })
    return () => {
      current = false
      mounted.current = false
    }
  }, [refresh, access])
  const kind = room?.kind
  useEffect(() => {
    if (fatal || !kind || old || busy || refreshing) return
    let timer: number | undefined,
      running = false,
      closed = false
    const delay = kind === 'board' || kind === 'chat' ? 3000 : kind === 'diff' ? 60000 : 9000
    const poll = async () => {
      if (document.hidden || running || closed) return
      running = true
      try {
        await refresh()
      } finally {
        running = false
        if (!closed && !document.hidden) timer = window.setTimeout(poll, delay)
      }
    }
    const focus = () => {
      window.clearTimeout(timer)
      if (!document.hidden) void poll()
    }
    if (!document.hidden) timer = window.setTimeout(poll, delay)
    document.addEventListener('visibilitychange', focus)
    return () => {
      closed = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', focus)
    }
  }, [kind, busy, fatal, old, refresh, refreshing])
  const change = async (op: string, data?: Submission, item?: string, file?: File) => {
    setBusy((n) => n + 1)
    setError('')
    seq.current++
    try {
      await request({ op, key: access, client: client.current, data, item }, file)
      if (op === 'delete') {
        forget(access)
        location.replace('/' + tool)
      } else await refresh(true)
      return true
    } catch (e) {
      setError(fault(e))
      return false
    } finally {
      setBusy((n) => n - 1)
    }
  }
  if (old || fatal || !room) {
    return (
      <div className="panel empty">
        {old || fatal ? (
          <>
            <Clock3 />
            <h2>{old ? '房间已过期' : fatal}</h2>
            <a className="btn" href={'/' + tool}>
              新建{titleOf[tool]}
            </a>
          </>
        ) : offline ? (
          <>
            <Notice bad>{offline}</Notice>
            <button className="btn" onClick={() => refresh(true)}>
              重试
            </button>
          </>
        ) : (
          <Spinner>正在打开房间</Spinner>
        )}
      </div>
    )
  }
  const props: RoomProps = {
    room,
    add: (data, file) => change(file ? 'upload' : 'add', data, undefined, file),
    edit: (op, id) => change(op, undefined, id),
    saving: busy > 0,
    download: (item) => request<Blob>({ op: 'download', key: access, client: client.current, item }),
  }
  const close = () => setModal('')
  return (
    <div className="stack">
      <div className="panel room-head">
        <div className="room-about">
          <div className="row small">
            <span className="label">
              <span>{roomName[room.kind]}</span>
            </span>
            <span className="muted">
              {room.admin ? '发起人' : room.kind === 'diff' ? '只读' : '参与者'} ·{' '}
              {dateTime(room.expires)} 到期
            </span>
          </div>
          <h1>{room.title}</h1>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setModal('share')}>
            <Share2 />
            {room.kind === 'diff' ? '分享对比' : '邀请参与'}
          </button>
          {room.admin && (
            <button className="btn" onClick={() => setModal('manage')}>
              <Settings2 />
              管理
            </button>
          )}
          <button
            className="icon"
            aria-label="立即同步"
            disabled={refreshing || !!busy}
            onClick={() => refresh(true)}
          >
            <RefreshCw className={refreshing ? 'spin' : ''} />
          </button>
        </div>
      </div>
      {room.admin && (
        <div className="admin-hint">
          <LockKeyhole />
          <span>
            当前地址有管理权限。请用「{room.kind === 'diff' ? '分享对比' : '邀请参与'}」发给朋友。
          </span>
          <Copy className="link-button" label="保存管理链接" value={urlFor(room.kind, access)} />
        </div>
      )}
      {room.closed && (
        <Notice>房间已停止编辑，现有内容仍可查看。{room.admin ? '可在管理中重新开放。' : ''}</Notice>
      )}
      <Notice bad>{offline}</Notice>
      {error && (
        <div className="row between" role="alert">
          <div className="grow">
            <Notice bad>{error}</Notice>
          </div>
          <button className="icon" aria-label="关闭提示" onClick={() => setError('')}>
            <X />
          </button>
        </div>
      )}
      {room.kind === 'pick' ? (
        <PickRoom {...props} />
      ) : room.kind === 'time' ? (
        <TimeRoom {...props} />
      ) : room.kind === 'collect' ? (
        <DropRoom {...props} />
      ) : room.kind === 'diff' ? (
        <SharedDiff room={room} />
      ) : (
        <DeskRoom {...props} />
      )}
      <div className="room-foot small muted">
        <span role="status">
          {busy ? '正在保存…' : offline ? '同步暂停' : last + ' 已同步'} · 房间 {room.id}
        </span>
        <a href={'/' + tool} className="text-link">
          再建一个
        </a>
      </div>
      {modal === 'share' && <Sharing room={room} access={access} close={close} />}
      {modal === 'manage' && room.admin && (
        <Modal title="管理房间" close={close}>
          <p className="muted small">管理链接可以控制和解散房间。请勿转发给参与者。</p>
          <Copy value={urlFor(room.kind, access)} label="复制管理链接" />
          {room.kind !== 'diff' && (
            <button
              className="btn"
              disabled={!!busy}
              onClick={async () => {
                await change(room.closed ? 'open' : 'close')
                close()
              }}
            >
              {room.closed ? <Unlock /> : <LockKeyhole />}
              {room.closed ? '重新开放' : '停止编辑'}
            </button>
          )}
          <button className="btn red" onClick={() => setModal('delete')}>
            <Trash2 />
            解散并清除房间
          </button>
        </Modal>
      )}
      {modal === 'delete' && room.admin && (
        <Confirm
          label="解散房间"
          detail="所有参与链接将立即失效，房间内容和文件会被清除。确定已保存需要的内容吗？"
          action={async () => {
            await change('delete')
          }}
          close={close}
        />
      )}
    </div>
  )
}
