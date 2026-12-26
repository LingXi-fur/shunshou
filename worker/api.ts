import { z } from 'zod'
import { ranking, recommendations } from '../lib/results'
import {
  CAP,
  DAY,
  MB,
  ext,
  formats,
  rid,
  safeName,
  type Info,
  type Kind,
  type Snapshot,
  type Submission,
} from '../lib/common'
import { Problem, cap, check, configFor, itemFor, keyOf, kindSchema, noteSchema, ttlOf } from './rules'

type DB = D1Database
type Room = {
  id: string
  kind: Kind
  title: string
  admin: string
  invite: string
  config: string
  created: number
  expires: number
  closed: number
}
type Row = {
  room: string
  id: string
  actor: string
  data: string
  posted: number
  bytes: number
  blob: string | null
}
const baseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}
const json = (payload: unknown, status = 200) => Response.json(payload, { status, headers: baseHeaders })
async function digest(input: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('')
}
const inviteFor = async (owner: string) => (await digest('share.' + owner)).slice(0, 48)
async function bytes(req: Request, max: number) {
  check(req.body, '缺少请求正文。')
  check(Number(req.headers.get('content-length') || 0) <= max, '提交内容过大。', 413)
  const reader = req.body.getReader()
  const buffers: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > max) {
        await reader.cancel()
        throw new Problem('提交内容过大。', 413)
      }
      buffers.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const out = new Uint8Array(total)
  let pos = 0
  for (const buf of buffers) {
    out.set(buf, pos)
    pos += buf.byteLength
  }
  return out
}
async function rate(db: DB, addr: string, what: string, ceiling: number, span = 600000, units = 1) {
  const bucket = Math.floor(Date.now() / span)
  const key = await digest(what + '|' + addr + '|' + bucket)
  const changed = await db
    .prepare(
      `INSERT INTO limits (id,units,until) VALUES (?,?,?)
    ON CONFLICT(id) DO UPDATE SET units=limits.units+excluded.units WHERE limits.units+excluded.units<=?`,
    )
    .bind(key, units, (bucket + 1) * span, ceiling)
    .run()
  check(changed.meta.changes, '这段时间的使用量已达上限，请稍后再试。', 429)
}
async function destroy(db: DB, store: R2Bucket | undefined, id: string) {
  // Deny new requests before removing any objects. Interrupted sweeps are retryable.
  await db.prepare('UPDATE rooms SET expires=0 WHERE id=?').bind(id).run()
  const files = await db
    .prepare('SELECT blob FROM items WHERE room=? AND blob IS NOT NULL')
    .bind(id)
    .all<{ blob: string }>()
  if (files.results.length) {
    if (!store) throw new Problem('暂时无法清理文件。', 503)
    await store.delete(files.results.map((o) => o.blob))
  }
  await db.prepare('DELETE FROM rooms WHERE id=? AND expires=0').bind(id).run()
}
async function sweep(db: DB, store: R2Bucket | undefined, now: number) {
  const old = await db
    .prepare('SELECT id FROM rooms WHERE expires<=? ORDER BY expires LIMIT 3')
    .bind(now)
    .all<{ id: string }>()
  for (const { id } of old.results) await destroy(db, store, id)
  await db.batch([
    db
      .prepare('DELETE FROM limits WHERE id IN (SELECT id FROM limits WHERE until<? LIMIT 300)')
      .bind(now),
    db
      .prepare('DELETE FROM feedback WHERE id IN (SELECT id FROM feedback WHERE created<? LIMIT 100)')
      .bind(now - DAY * 90),
  ])
}
async function put(
  db: DB,
  room: Room,
  actor: string,
  id: string,
  data: Submission,
  blob: string | null = null,
) {
  const replace = room.kind === 'time' || room.kind === 'pick'
  // Enforce both caps and duplicate rules in the write, including racing submissions.
  const sql = `INSERT INTO items (room,id,actor,data,bytes,blob,posted)
    SELECT ?,?,?,?,?,?,? FROM rooms WHERE id=? AND closed=0 AND expires>?
    AND (SELECT count(*) FROM items WHERE room=? AND id<>?)<?
    AND (SELECT coalesce(sum(bytes),0) FROM items WHERE room=?) + ? <= ?
    ON CONFLICT(room,id) DO ${replace ? 'UPDATE SET data=excluded.data, posted=excluded.posted WHERE items.actor=excluded.actor' : 'NOTHING'}`
  const now = Date.now()
  const result = await db
    .prepare(sql)
    .bind(
      room.id,
      id,
      actor,
      JSON.stringify(data),
      data.size || 0,
      blob,
      now,
      room.id,
      now,
      room.id,
      id,
      cap(room.kind),
      room.id,
      data.size || 0,
      80 * MB,
    )
    .run()
  check(
    result.meta.changes,
    room.kind === 'collect'
      ? '此姓名或编号已交过、收集已结束或总量超过 80 MB。重交前请先撤回自己的文件。'
      : '房间已满或已结束。',
    409,
  )
}
async function upload(
  req: Request,
  db: DB,
  bucket: R2Bucket | undefined,
  ip: string,
  room: Room,
  cfg: Info,
  actor: string,
  raw: unknown,
) {
  check(room.kind === 'collect' && bucket, '此处暂时不能上传文件。', 503)
  check(!cfg.due || Date.now() < cfg.due, '收集已截止。', 409)
  const { name, file } = z
    .object({ name: z.string().trim().min(1).max(60), file: z.string().trim().min(1).max(180) })
    .parse(raw)
  if (cfg.roster?.length) check(cfg.roster.includes(name), '提交信息不匹配，请向发起人核对姓名或编号。')
  const filename = safeName(file)
  const suffix = ext(filename)
  check(
    formats.includes(suffix) && (!cfg.accept?.length || cfg.accept.includes(suffix)),
    '文件后缀不在本次允许范围内。',
  )
  const body = await bytes(req, cfg.limit! * MB)
  check(body.length > 0, '不能提交空文件。')
  await rate(db, ip, 'file', 160, 3600000, Math.ceil(body.length / MB))
  await rate(db, 'all', 'file', 1200, DAY, Math.ceil(body.length / MB))
  const id = (await digest(room.id + '|' + name)).slice(0, 32)
  const path = 'inbox/' + room.id + '/' + rid()
  const normalized = cfg.rename ? (safeName(name).slice(0, 45) || '提交') + '_' + filename : filename
  const data = { name, file: normalized, size: body.length }
  check(!cfg.due || Date.now() < cfg.due, '收集已截止。', 409)
  await bucket.put(path, body, { httpMetadata: { contentType: 'application/octet-stream' } })
  try {
    check(!cfg.due || Date.now() < cfg.due, '收集已截止。', 409)
    await put(db, room, actor, id, data, path)
  } catch (error) {
    await bucket.delete(path)
    throw error
  }
  return json({ ok: true })
}
async function read(
  db: DB,
  room: Room,
  cfg: Info,
  actor: string,
  admin: boolean,
  key: string,
  rev: unknown,
) {
  const privateFiles = room.kind === 'collect' && !admin
  const items = await db
    .prepare(
      'SELECT id, actor, data, posted FROM items WHERE room=?' +
        (privateFiles ? ' AND actor=?' : '') +
        ' ORDER BY posted, id',
    )
    .bind(...(privateFiles ? [room.id, actor] : [room.id]))
    .all<Pick<Row, 'id' | 'actor' | 'data' | 'posted'>>()
  const rows = items.results
  const revision = await digest(
    [room.closed, actor, admin, ...rows.map((v) => v.id + '-' + v.posted + '-' + v.data.length)].join(
      ',',
    ),
  )
  if (rev === revision) return json({ unchanged: true })
  const hide =
    room.kind === 'pick' && cfg.blind && !room.closed && !admin && !rows.some((r) => r.actor === actor)
  const config = { ...cfg }
  if (privateFiles) delete config.roster
  const snapshot: Snapshot = {
    id: room.id,
    kind: room.kind,
    title: room.title,
    expires: room.expires,
    created: room.created,
    admin,
    closed: !!room.closed,
    config,
    invite: admin ? room.id + '.' + (await inviteFor(key)) : undefined,
    count: rows.length,
    revision,
    items: hide
      ? []
      : rows.map((v) => ({
          id: v.id,
          mine: v.actor === actor,
          data: JSON.parse(v.data),
          posted: v.posted,
        })),
  }
  if (room.kind === 'time' && cfg.anonymous) {
    snapshot.summary = recommendations(
      cfg.times!,
      snapshot.items.map((i) => i.data),
    )
    snapshot.items = snapshot.items.filter((i) => i.mine)
  }
  if (room.kind === 'pick' && !hide) {
    snapshot.scores = ranking(
      cfg.options!.length,
      snapshot.items.map((i) => i.data),
    )
    snapshot.comments = snapshot.items
      .map((i) => i.data.text || '')
      .filter(Boolean)
      .sort()
    snapshot.items = snapshot.items.filter((i) => i.mine)
  }
  return json(snapshot)
}

const actionSchema = z.object({
  op: z.string().max(20),
  key: z.string().max(100).optional(),
  client: z.string().max(64).optional(),
  item: z.string().max(64).optional(),
  kind: z.unknown(),
  title: z.unknown(),
  ttl: z.unknown(),
  data: z.unknown(),
  revision: z.unknown(),
})
export async function api(req: Request, env: Cloudflare.Env, wait: (p: Promise<unknown>) => void) {
  try {
    const db = env.DB
    check(db, '数据库未就绪。', 503)
    const url = new URL(req.url)
    if (url.pathname === '/api/ready' && req.method === 'GET') {
      await db.prepare('SELECT 1 FROM rooms LIMIT 1').first()
      return json({ ok: true, files: !!env.BUCKET })
    }
    check(req.method === 'POST' && req.headers.get('x-shunshou') === '1', '请求方式不支持。', 405)
    const origin = req.headers.get('origin')
    check(
      !origin || origin === url.origin || new URL(origin).host === req.headers.get('host'),
      '请从本站发起请求。',
      403,
    )
    const ip = req.headers.get('cf-connecting-ip') || 'local'
    const now = Date.now()
    const file = url.pathname === '/api/upload'
    const raw = file
      ? decodeURIComponent(req.headers.get('x-meta') || '')
      : new TextDecoder().decode(await bytes(req, 1000000))
    const a = actionSchema.parse(JSON.parse(raw))
    check(file === (a.op === 'upload'), '提交路径不正确。')
    const sweepLater = () => wait(sweep(db, env.BUCKET, now).catch(() => {}))
    if (a.op === 'feedback') {
      const note = noteSchema.parse(a.data)
      await rate(db, ip, 'feedback', 10)
      await rate(db, 'all', 'notes', 2000, DAY)
      const id = rid(10)
      await db
        .prepare('INSERT INTO feedback(id,tool,category,message,created) VALUES(?,?,?,?,?)')
        .bind(id, note.tool, note.category, note.message, now)
        .run()
      sweepLater()
      return json({ id })
    }
    if (a.op === 'inbox' || a.op === 'discard') {
      const token = keyOf(a.key)
      if (!env.FEEDBACK_HASH || (await digest('inbox.' + token)) !== env.FEEDBACK_HASH) {
        await rate(db, ip, 'inbox', 15)
        throw new Problem('管理凭据无效，请从本地管理入口打开。', 403)
      }
      if (a.op === 'discard') {
        check(a.item, '请选择一条反馈。')
        await db.prepare('DELETE FROM feedback WHERE id=?').bind(a.item).run()
      }
      // New clients page by (time, id) so simultaneous submissions never fall between pages.
      // Numeric cursors remain valid for older browser sessions.
      const page = z
        .union([
          z.number().int(),
          z.object({ created: z.number().int(), id: z.string().regex(/^[a-f0-9]{20}$/) }),
        ])
        .optional()
        .parse(a.data)
      const prev = typeof page === 'object' ? page.created : (page ?? now + 1)
      const cursor = typeof page === 'object' ? page.id : ''
      const notes = await db
        .prepare(
          'SELECT id,tool,category,message,created FROM feedback WHERE created>=? AND (created<? OR (created=? AND id<?)) ORDER BY created DESC, id DESC LIMIT 101',
        )
        .bind(now - 90 * DAY, prev, prev, cursor)
        .all()
      return json({ notes: notes.results.slice(0, 100), more: notes.results.length > 100 })
    }
    if (a.op === 'create') {
      const kind = kindSchema.parse(a.kind)
      const ttl = ttlOf(a.ttl)
      const expires = now + ttl
      const title = z.string().trim().min(1).max(90).parse(a.title)
      const cfg = configFor(kind, a.data, now, expires)
      const encoded = JSON.stringify(cfg)
      await rate(db, ip, 'create', 32, 3600000)
      await rate(db, 'all', 'create', 4000, DAY)
      if (encoded.length > 20000) await rate(db, 'all', 'large', 300, DAY)
      const id = rid(12),
        owner = rid(),
        invite = await inviteFor(owner)
      await db
        .prepare(
          'INSERT INTO rooms (id,kind,title,admin,invite,config,created,expires) VALUES (?,?,?,?,?,?,?,?)',
        )
        .bind(
          id,
          kind,
          title,
          await digest('key.' + owner),
          await digest('key.' + invite),
          encoded,
          now,
          expires,
        )
        .run()
      sweepLater()
      return json({ key: id + '.' + owner, invite: id + '.' + invite, expires })
    }
    const parsed = CAP.exec(a.key || '')
    check(parsed, '房间链接不完整。', 404)
    const [, id, key] = parsed
    const room = await db.prepare('SELECT * FROM rooms WHERE id=?').bind(id).first<Room>()
    const signature = await digest('key.' + key)
    const admin = room?.admin === signature
    check(room && (admin || room.invite === signature), '链接无效或房间已被清理。', 404)
    if (room.expires <= now) {
      sweepLater()
      throw new Problem('房间已过期，内容不可再访问。', 410)
    }
    const actor = await digest(id + '.' + keyOf(a.client))
    const cfg = JSON.parse(room.config) as Info
    if (a.op === 'read') {
      if (Math.random() < 0.025) sweepLater()
      return await read(db, room, cfg, actor, admin, key, a.revision)
    }
    await rate(db, ip, 'write', 400, 60000)
    if (a.op === 'delete' || a.op === 'close' || a.op === 'open') {
      check(admin, '仅发起人可以管理房间。', 403)
      if (a.op === 'delete') await destroy(db, env.BUCKET, id)
      else
        await db
          .prepare('UPDATE rooms SET closed=? WHERE id=?')
          .bind(Number(a.op === 'close'), id)
          .run()
      return json({ ok: true })
    }
    if (a.op === 'download' || a.op === 'remove' || a.op === 'toggle') {
      check(a.item, '请选择内容。')
      const entry = await db
        .prepare('SELECT * FROM items WHERE room=? AND id=?')
        .bind(id, a.item)
        .first<Row>()
      check(entry, '内容不存在或已被撤回。', 404)
      if (a.op === 'toggle') {
        check(room.kind === 'todo' && !room.closed, '待办已停止编辑。', 409)
        const result = await db
          .prepare(
            `UPDATE items SET data=?,posted=? WHERE room=? AND id=? AND data=? AND EXISTS (SELECT 1 FROM rooms WHERE id=? AND closed=0)`,
          )
          .bind(
            JSON.stringify({ ...JSON.parse(entry.data), checked: !JSON.parse(entry.data).checked }),
            now,
            id,
            entry.id,
            entry.data,
            id,
          )
          .run()
        check(result.meta.changes, '状态已更新，请刷新后再试。', 409)
        return json({ ok: true })
      }
      check(admin || entry.actor === actor, '你没有操作这项内容的权限。', 403)
      if (a.op === 'download') {
        check(entry.blob && room.kind === 'collect' && env.BUCKET, '此项没有文件。', 404)
        const obj = await env.BUCKET.get(entry.blob)
        check(obj, '文件已不存在。', 404)
        return new Response(obj.body as unknown as BodyInit, {
          headers: {
            ...baseHeaders,
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': 'attachment; filename="download"',
            'Content-Security-Policy': "default-src 'none'; sandbox",
          },
        })
      }
      check(!room.closed || admin, '房间已停止编辑。', 409)
      check(
        (room.kind !== 'pick' && room.kind !== 'time') || entry.actor === actor,
        '只能修改自己的选择。',
        403,
      )
      check(!cfg.due || now < cfg.due || admin, '收集已截止。', 409)
      if (entry.blob) {
        check(env.BUCKET, '文件存储暂不可用。', 503)
        await env.BUCKET.delete(entry.blob)
      }
      await db
        .prepare('DELETE FROM items WHERE room=? AND id=? AND actor=? AND posted=?')
        .bind(id, entry.id, entry.actor, entry.posted)
        .run()
      return json({ ok: true })
    }
    check(!room.closed, '房间已停止编辑。', 409)
    if (a.op === 'upload') return await upload(req, db, env.BUCKET, ip, room, cfg, actor, a.data)
    check(a.op === 'add', '未识别的操作。')
    const item = itemFor(room.kind, cfg, a.data)
    const itemId =
      room.kind === 'pick' || room.kind === 'time'
        ? (await digest('response.' + actor)).slice(0, 32)
        : rid(12)
    await put(db, room, actor, itemId, item)
    return json({ ok: true })
  } catch (e) {
    if (e instanceof Problem) return json({ message: e.message }, e.status)
    if (e instanceof z.ZodError || e instanceof SyntaxError || e instanceof URIError)
      return json({ message: '内容或格式不符合要求，请检查后重试。' }, 400)
    // Never put the incoming URL, capabilities, user documents or messages in logs.
    console.error('Request failed', e instanceof Error ? e.name : 'unknown')
    return json({ message: '服务暂时不可用，请稍后重试。' }, 503)
  }
}
