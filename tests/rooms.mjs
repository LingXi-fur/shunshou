import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
const origin = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname))
  throw new Error('Local integration checks require loopback')
const active = new Set()
const actor = () => randomBytes(24).toString('hex')
const a = actor(),
  b = actor(),
  c = actor()
let checks = 0
async function call(op, options = {}, expected = 200, file) {
  const data = JSON.stringify({ op, client: a, ...options })
  const res = await fetch(origin + (file ? '/api/upload' : '/api/v1'), {
    method: 'POST',
    headers: {
      'content-type': file ? 'application/octet-stream' : 'application/json',
      'x-shunshou': '1',
      origin,
      ...(file ? { 'x-meta': encodeURIComponent(data) } : {}),
    },
    body: file || data,
  })
  if (res.status !== expected)
    throw new Error(
      op +
        ' returned ' +
        res.status +
        ' expected ' +
        expected +
        ' ' +
        (await res.text()).slice(0, 90).replace(/[0-9a-f]{24,}/gi, '[id]'),
    )
  checks++
  if (expected === 200 && op === 'download') return await res.text()
  return await res.json()
}
async function create(kind, data = {}, ttl = 3600000) {
  const r = await call('create', { kind, title: '回归测试', data, ttl })
  active.add(r.key)
  assert.notEqual(r.key, r.invite)
  return r
}
async function drop(key) {
  await call('delete', { key })
  active.delete(key)
}
const fetchRoom = (key, client = a) => call('read', { key, client })
const add = (key, client, data, status = 200) => call('add', { key, client, data }, status)
try {
  const r = await create('pick', { options: [{ label: 'X' }, { label: 'Y' }], blind: true })
  const guest = await fetchRoom(r.invite, b)
  assert.ok(!guest.admin && !guest.invite && !guest.actor && !guest.key)
  assert.equal((await fetchRoom(r.key)).invite, r.invite)
  await add(r.invite, b, { choice: 1, text: '第一张' })
  assert.equal((await fetchRoom(r.invite, c)).items.length, 0)
  await add(r.invite, b, { choice: 0 })
  assert.equal((await fetchRoom(r.key)).count, 1)
  await call('close', { key: r.invite }, 403)
  await call('close', { key: r.key })
  await add(r.invite, c, { choice: 1 }, 409)
  assert.equal((await fetchRoom(r.invite, c)).scores[0].score, 1)
  assert.equal((await fetchRoom(r.invite, c)).items.length, 0)
  await call('open', { key: r.key })
  await add(r.invite, c, { choice: 1 })
  assert.equal((await fetchRoom(r.key)).count, 2)
  await drop(r.key)
  await call('read', { key: r.invite }, 404)
  console.log('PASS single choice, blind, reopen, participant isolation and expiry by deletion')
  const duel = await create('pick', { duel: true, options: ['A', 'B', 'C'].map((label) => ({ label })) })
  await add(duel.invite, a, { order: [2, 1, 0] }, 400)
  await add(duel.invite, a, { order: [0, 2, 1] })
  await drop(duel.key)
  const time = await create('time', {
    times: [Date.now() + 3600000, Date.now() + 7200000],
    zone: 'Asia/Shanghai',
    length: 30,
    anonymous: true,
  })
  await add(time.invite, a, { must: true, grades: [0, 1] })
  await add(time.invite, b, { grades: [2, 0] })
  await add(time.invite, b, { grades: [1] }, 400)
  assert.equal((await fetchRoom(time.key)).count, 2)
  const anonymous = await fetchRoom(time.invite, c)
  assert.equal(anonymous.items.length, 0)
  assert.equal(anonymous.summary.length, 2)
  await drop(time.key)
  console.log('PASS duel round validation, schedules')
  const files = await create('collect', {
    roster: ['测试甲', '测试乙'],
    accept: ['txt'],
    limit: 1,
    rename: true,
  })
  const info = { key: files.invite, client: b, data: { name: '测试甲', file: '示例.txt' } }
  assert.equal((await fetchRoom(files.invite, b)).config.roster, undefined)
  await call('upload', { ...info, data: { name: '甲', file: '示例.txt' } }, 400, 'test')
  await call('upload', { ...info, data: { name: '测试甲', file: '示例.md' } }, 400, 'test')
  await call('upload', info, 200, 'test')
  await call('upload', info, 409, 'duplicate')
  const admin = await fetchRoom(files.key)
  assert.equal(admin.items.length, 1)
  assert.equal(admin.items[0].data.file, '测试甲_示例.txt')
  const item = admin.items[0].id
  assert.equal((await fetchRoom(files.invite, c)).items.length, 0)
  assert.equal((await fetchRoom(files.invite, b)).items.length, 1)
  await call('download', { key: files.invite, item, client: c }, 403)
  assert.equal(await call('download', { key: files.key, item }), 'test')
  await call('remove', { key: files.invite, item, client: c }, 403)
  await call('remove', { key: files.invite, item, client: b })
  await call('upload', info, 200, 'new')
  assert.equal(await call('download', { key: files.key, item }), 'new')
  await drop(files.key)
  console.log(
    'PASS D1 and R2 collection, rename, no roster exposure, duplicate, withdrawal and re-submit',
  )
  for (const [kind, sample] of Object.entries({
    chat: { text: 'hi' },
    todo: { text: 'buy' },
    clip: { text: '1' },
    wall: { text: 'x' },
    board: { weight: 3, color: '#233047', path: [0, 0, 500, 100] },
  })) {
    const row = await create(kind)
    await add(row.invite, b, sample)
    const data = await fetchRoom(row.invite, c)
    assert.equal(data.items.length, 1)
    assert.equal(data.items[0].mine, false)
    const item = data.items[0].id
    if (kind === 'todo') {
      await call('toggle', { key: row.invite, item, client: c })
      assert.ok((await fetchRoom(row.key)).items[0].data.checked)
    }
    await call('remove', { key: row.key, item })
    await drop(row.key)
    console.log('PASS ' + kind)
  }
  const compare = await create('diff', { compare: 'text', sides: ['abc', 'abcd'] })
  await add(compare.invite, b, { text: 'ignored' }, 400)
  assert.equal((await fetchRoom(compare.invite)).config.sides[1], 'abcd')
  await drop(compare.key)
  console.log('PASS read-only text comparison')
  const note = await call('feedback', {
    data: { tool: 'home', category: '功能建议', message: '仅本地测试' },
  })
  await call('inbox', { key: b }, 403)
  const path = process.env.SS_TEST_ADMIN_HTML || 'outputs/inbox/index.html'
  if (existsSync(path)) {
    const key = readFileSync(path, 'utf8').match(/#owner=([0-9a-f]{48})/)[1]
    const owner = await call('inbox', { key })
    assert.ok(owner.notes.some((n) => n.id === note.id))
    const deleted = await call('discard', { key, item: note.id })
    assert.ok(!deleted.notes.some((n) => n.id === note.id))
    for (const tool of ['roster', 'groups', 'split']) {
      const ticket = await call('feedback', {
        client: actor(),
        data: { tool, category: '功能建议', message: '仅本地测试 ' + tool },
      })
      const received = await call('inbox', { key })
      assert(received.notes.some((n) => n.id === ticket.id && n.tool === tool))
      const cleaned = await call('discard', { key, item: ticket.id })
      assert(!cleaned.notes.some((n) => n.id === ticket.id))
    }
    console.log('PASS private feedback receive and delete for home, roster, groups, split')
  }
  console.log('PASS ' + checks + ' request assertions')
} finally {
  for (const key of active) await drop(key).catch(() => console.warn('Local fixture cleanup pending'))
}
