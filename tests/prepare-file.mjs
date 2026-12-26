import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createCanvas } from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
const base = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Loopback only')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
const client = randomBytes(24).toString('hex')
const errors = []
const rooms = new Set()
const call = async (op, body) => {
  const r = await fetch(base + '/api/v1', {
    method: 'POST',
    headers: { origin: base, 'content-type': 'application/json', 'x-shunshou': '1' },
    body: JSON.stringify({ op, client, ...body }),
  })
  assert.equal(r.status, 200, op + ' failed on local server')
  return r.json()
}
const ctx = createCanvas(960, 720).getContext('2d')
const pixels = ctx.createImageData(960, 720)
let v = 5299
for (let i = 0; i < pixels.data.length; i++) {
  v = (Math.imul(1664525, v) + 1013904223) >>> 0
  pixels.data[i] = i % 4 === 3 ? 255 : v >>> 24
}
ctx.putImageData(pixels, 0, 0)
const image = { name: '练习题.png', mimeType: 'image/png', buffer: ctx.canvas.toBuffer('image/png') }
assert.ok(image.buffer.length > 1048576)
const fixture = async (accept) => {
  const r = await call('create', {
    title: '交一份练习',
    kind: 'collect',
    data: { roster: ['同学甲'], rename: true, limit: 1, accept },
    ttl: 3600000,
  })
  rooms.add(r.key)
  return r
}
mkdirSync('work/screens', { recursive: true })
const open = async (key, mobile = false) => {
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: mobile ? { width: 320, height: 765 } : { width: 1150, height: 812 },
    acceptDownloads: true,
  })
  page.setDefaultTimeout(11500)
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
  await page.goto(base + '/collect#r=' + key, { waitUntil: 'domcontentloaded' })
  return page
}
const btn = (page, name) => page.getByRole('button', { name, exact: true })
const take = async (page, label) => {
  const [file] = await Promise.all([page.waitForEvent('download'), btn(page, label).click()])
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) }
}
let guest
try {
  for (const accept of [['png', 'jpeg'], ['pdf'], ['txt']]) {
    const pdf = accept[0] === 'pdf'
    const { key, invite } = await fixture(accept)
    guest = await open(invite, true)
    const uploads = []
    guest.on('request', (r) => {
      if (new URL(r.url()).pathname === '/api/upload') uploads.push(r.method())
    })
    await guest.getByLabel('姓名或编号').fill('同学甲')
    if (accept[0] === 'txt') {
      assert.equal(await btn(guest, '先处理图片').count(), 0)
      assert.equal(await btn(guest, '图片转 PDF').count(), 0)
      await guest.close()
      guest = null
      continue
    }
    if (pdf) {
      await btn(guest, '图片转 PDF').click()
      await guest.locator('.photo-add input').setInputFiles([image, image])
      await guest.locator('.photo-item').nth(1).waitFor()
      assert.equal(await guest.getByLabel('整份上限 (KB)').inputValue(), '1000')
    } else {
      await guest.locator('input[type=file]').setInputFiles(image)
      await guest.getByText('请选择非空且不超过 1 MB 的文件。').waitFor()
      assert.ok(await btn(guest, '确认提交').isDisabled())
      await btn(guest, '处理这张图片').click()
      await guest.locator('.photo-item').first().waitFor()
      assert.equal(await guest.getByLabel('每张上限 (KB)').inputValue(), '1000')
    }
    const dialog = guest.getByRole('dialog', { name: '提交前处理图片' })
    assert.equal(await dialog.getByText('复制设置链接').count(), 0)
    await dialog.locator('.photo-build').click()
    await btn(guest, '使用这份文件').waitFor()
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), 'dialog overflows')
    await guest.screenshot({ path: 'work/screens/prepare-' + accept[0] + '.png' })
    const out = await take(guest, '下载')
    assert.ok(out.bytes.length <= 1048576 && out.bytes.length > 1000)
    assert.ok(out.name.endsWith(pdf ? '.pdf' : '.jpeg'))
    if (pdf) assert.equal(out.bytes.subarray(0, 5).toString(), '%PDF-')
    else assert.equal(out.bytes.readUInt16BE(0), 65496)
    await btn(guest, '预览').click()
    await guest.getByRole('dialog', { name: '预览成品' }).getByRole('button', { name: '关闭' }).click()
    await btn(guest, '使用这份文件').click()
    await guest.locator('label.dropzone').getByText(out.name).waitFor()
    assert.ok(await btn(guest, '确认提交').isEnabled())
    assert.deepEqual(uploads, [])
    assert.equal((await call('read', { key })).items.length, 0)
    await btn(guest, '确认提交').click()
    await guest.getByText('提交成功，回执已生成').waitFor()
    assert.equal(uploads.length, 1)
    assert.equal(uploads[0], 'POST')
    const receipt = await take(guest, '下载')
    assert.ok(receipt.bytes.equals(out.bytes), 'receipt bytes differ from preview')
    const owner = await open(key)
    try {
      const archive = unzipSync((await take(owner, '打包下载 ZIP')).bytes)
      const name = '同学甲_' + out.name
      assert.deepEqual(Object.keys(archive), [name])
      assert.ok(Buffer.from(archive[name]).equals(out.bytes))
    } finally {
      await owner.close()
    }
    await guest.close()
    guest = null
    console.log(
      'PASS ' +
        accept.join('/') +
        ' ' +
        image.buffer.length +
        ' bytes input, ' +
        out.bytes.length +
        ' output, explicit send only, single upload, host ZIP bytes match',
    )
  }
  assert.deepEqual(errors, [])
  console.log('PASS no image editor offered for text-only collections')
} catch (e) {
  if (guest && !guest.isClosed()) {
    await guest.screenshot({ path: 'work/screens/prepare-error.png' })
    console.log((await guest.locator('main').innerText()).slice(-600))
  }
  throw e
} finally {
  await browser.close()
  for (const key of rooms) await call('delete', { key })
  console.log('Removed ' + rooms.size + ' test rooms')
}
