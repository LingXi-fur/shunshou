import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { zipSync, unzipSync, strToU8 } from 'fflate'
import qr from 'qrcode'
import assert from 'node:assert/strict'
const origin = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname))
  throw new Error('Local fixtures only')
const pages = process.env.SHUNSHOU_TEST_PAGES === '1'
const route = (name) => origin + (pages ? '/#' : '/') + name
mkdirSync('work/screens', { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
let page
const net = [],
  errors = []
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => btn(name).click()
const shot = (name) => page.screenshot({ path: 'work/screens/' + name + '.png', fullPage: true })
const see = (text, timeout = 15000) =>
  page.getByText(text, { exact: false }).first().waitFor({ timeout })
const fixture = (name, base64) => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.from(base64.split(',')[1], 'base64'),
})
const download = async (name) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(name)])
  return readFileSync(await dl.path())
}
async function run(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return
  try {
    await fn()
    console.log('PASS', name)
  } catch (e) {
    process.exitCode = 1
    console.log('FAIL', name, e.message.slice(0, 250))
    await shot(name + '-err')
    console.log((await page.locator('main').innerText()).slice(-380))
  }
}
try {
  page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1150, height: 830 } })
  page.setDefaultTimeout(13000)
  await page.goto('about:blank')
  const [src, edit] = await page.evaluate(
    async (code) => {
      const c = document.createElement('canvas')
      c.width = 820
      c.height = 410
      const x = c.getContext('2d')
      x.fillStyle = 'white'
      x.fillRect(0, 0, c.width, c.height)
      x.fillStyle = '#1b2444'
      x.font = 'bold 32px Arial'
      x.fillText('Contact / Example', 36, 70)
      x.font = '32px Arial'
      x.fillText('138 0013 8000', 36, 161)
      x.fillText('test@example.org', 36, 233)
      x.fillText('A public message', 36, 308)
      const i = new Image()
      i.src = code
      await i.decode()
      x.drawImage(i, 540, 65, 232, 232)
      const first = c.toDataURL()
      x.fillStyle = '#5486f5'
      x.fillRect(25, 24, 120, 80)
      return [first, c.toDataURL()]
    },
    await qr.toDataURL('fixture-001', { width: 232 }),
  )
  const files = [fixture('test-1.png', src), fixture('test-2.png', edit)]
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  page.on('request', (r) => {
    if (
      r.method() !== 'GET' ||
      (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:'))
    )
      net.push([r.method(), new URL(r.url()).pathname.slice(0, 45)])
  })
  page.on('response', (r) => {
    if (r.status() >= 400)
      console.log('bad response', r.status(), new URL(r.url()).pathname.slice(0, 60))
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('browser', m.text().slice(0, 125))
  })
  if (pages)
    await run('portal', async () => {
      await page.goto(origin + '/')
      await see('本机工具')
      assert.equal(await page.locator('.local-shelf a').count(), 8)
      assert.equal(await page.locator('.online-list a[href^="https://"]').count(), 4)
      await shot('pages-desktop')
      await page.setViewportSize({ width: 375, height: 812 })
      await shot('pages-mobile')
      for (const width of [320, 375, 768, 1150]) {
        await page.setViewportSize({ width, height: 812 })
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      }
      await page.locator('.local-shelf a[href="#diff"]').click()
      await click('试试示例')
      await see('复制改动')
      assert.equal(await btn('分享设置').count(), 0)
      await page.locator('.breadcrumbs a').click()
      await see('本机工具')
      await page.locator('.local-shelf a[href="#mask"]').click()
      await see('截图不上传')
      await page.goto('about:blank')
    })
  await run('doc', async () => {
    const docx = zipSync({
      'word/document.xml': strToU8(
        '<w:document xmlns:w="urn:test"><w:body><w:p><w:r><w:t>时间改到星期三</w:t></w:r></w:p></w:body></w:document>',
      ),
    })
    const p = await browser.newPage()
    await p.setContent('<p>Compare PDF Document</p>')
    const pdf = await p.pdf()
    await p.close()
    await page.goto(route('diff'))
    await page
      .locator('input[type=file]')
      .nth(0)
      .setInputFiles({
        name: 'a.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: Buffer.from(docx),
      })
    await see('a.docx')
    assert.equal(await page.getByLabel('旧版文本').inputValue(), '时间改到星期三')
    await page
      .locator('input[type=file]')
      .nth(1)
      .setInputFiles({ name: 'b.pdf', mimeType: 'application/pdf', buffer: pdf })
    await see('b.pdf')
    assert.match(await page.getByLabel('新版文本').inputValue(), /Compare PDF Document/)
    await click('开始对比')
    const changes = await download('导出改动')
    assert.ok(changes.toString().includes('星期三'))
  })
  await run('image', async () => {
    await page.goto(route('diff'))
    await click('图片')
    const blocks = page.locator('main .two > div')
    await blocks.nth(0).locator('input[type=file]').first().setInputFiles(files[0])
    await see('test-1.png')
    await blocks.nth(1).locator('input[type=file]').first().setInputFiles(files[1])
    await see('test-2.png')
    await click('开始对比')
    await click('差异高亮')
    await see('像素不同')
    assert.match(await page.locator('main').innerText(), /2.86% 像素不同/)
    await shot('images')
    const bytes = await download('下载差异图')
    assert.ok(bytes.length > 500)
  })
  await run('mask-recovery', async () => {
    // Hold the real model request so cancellation is tested *before* OCR is ready.
    const context = page.context()
    const model = '**/engine/chi_sim.traineddata.gz'
    const observed = []
    const observe = (req) => {
      if (/\/engine\/(worker\.min|tesseract-core|chi_sim|eng\.)/.test(req.url()))
        observed.push(new URL(req.url()).pathname)
    }
    context.on('request', observe)
    let release
    const held = new Promise((resolve) => {
      release = resolve
    })
    const hold = async (route) => {
      await held
      await route.abort().catch(() => {})
    }
    const fail = (route) => route.abort()
    const workers = () => page.workers().filter((w) => w.url().endsWith('/engine/worker.min.js'))
    const boxes = () => page.locator('.mask-list button').count()
    const reviewed = page.getByLabel('已检查这张图的遮盖范围')
    try {
      await page.goto(route('mask'))
      await page.locator('input[type=file]').setInputFiles(files)
      await see('第 2 张')
      await click('遮顶栏')
      await click('只查二维码和条码')
      await see('未检查文字')
      assert.deepEqual(observed, [])
      await see('识别 · 二维码')
      await page.getByRole('button', { name: /第 2 张/ }).click()
      await see('识别 · 二维码')
      await page.getByRole('button', { name: /第 1 张/ }).click()
      await page.getByRole('checkbox', { name: /识别与整列/ }).uncheck()
      const before = await boxes()
      await reviewed.check()
      await context.route(model, hold)
      const pending = page.waitForRequest(model)
      await click('本地自动识别')
      await pending
      assert.equal(workers().length, 1)
      const closed = new Promise((resolve) => workers()[0].once('close', resolve))
      for (const width of [320, 375, 768, 1150]) {
        await page.setViewportSize({ width, height: 820 })
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      }
      await page.setViewportSize({ width: 375, height: 810 })
      await shot('mask-waiting')
      await click('停止识别')
      await see('已停止识别', 3000)
      await page.waitForFunction(() => !document.querySelector('.mask-list button:disabled'))
      await Promise.race([closed, page.waitForTimeout(1500)])
      assert.equal(workers().length, 0)
      assert.equal(await boxes(), before)
      assert.equal(await reviewed.isChecked(), false)
      assert.equal(await btn('导出这一张').isDisabled(), true)
      // Hand editing and a second quick scan must work while the old request is still held.
      await page.locator('canvas').scrollIntoViewIfNeeded()
      const pos = await page.locator('canvas').boundingBox()
      await page.mouse.move(pos.x + 20, pos.y + 35)
      await page.mouse.down()
      await page.mouse.move(pos.x + 104, pos.y + 67, { steps: 4 })
      await page.mouse.up()
      await see('手动遮盖')
      await click('只查二维码和条码')
      await see('未检查文字')
      release()
      await context.unroute(model, hold)
      assert.equal(await boxes(), before + 1)
      await context.route(model, fail)
      await click('本地自动识别')
      await see('部分文字识别失败', 10000)
      await context.unroute(model, fail)
      assert.equal(await boxes(), before + 1)
      await see('手动遮盖')
      await click('本地自动识别')
      await see('识别 · 邮箱', 85000)
      await see('个候选区域')
      await see('手动遮盖')
      const after = await boxes()
      assert(after > before + 1)
      await click('只查二维码和条码')
      await see('未检查文字')
      assert.equal(await boxes(), after)
      await see('识别 · 邮箱')
      await reviewed.check()
      assert((await download('导出这一张')).length > 500)
      assert.equal(workers().length, 0)
      await shot('mask-recovery')
      console.log(
        'PASS codes only without OCR, cancel while loading, manual retry, offline model, masks retained',
      )
    } finally {
      release()
      context.off('request', observe)
      await context.unroute(model, hold)
      await context.unroute(model, fail)
      await page.setViewportSize({ width: 1150, height: 830 })
      await page.goto('about:blank')
    }
  })
  await run('mask', async () => {
    await page.goto(route('mask'))
    await page.locator('input[type=file]').setInputFiles(files)
    await see('第 2 张')
    await page.getByRole('checkbox', { name: /识别与整列/ }).uncheck()
    await click('本地自动识别')
    await see('个候选区域', 85000)
    const state = await page.locator('main').innerText()
    console.log(
      'OCR labels',
      state
        .split('\n')
        .filter((l) => l.includes('识别 · '))
        .join(' / '),
    )
    await shot('mask')
    assert.match(state, /识别 · 二维码/)
    assert.match(state, /识别 · (号码|邮箱|昵称或账号)/)
    assert.doesNotMatch(state, /部分文字识别失败/)
    const xy = await page.locator('canvas').boundingBox()
    await page.mouse.move(xy.x + 12, xy.y + 12)
    await page.mouse.down()
    await page.mouse.move(xy.x + 260, xy.y + 95, { steps: 6 })
    await page.mouse.up()
    await see('手动遮盖')
    assert(await btn('复制打码图').isDisabled())
    await page.getByLabel('已检查这张图的遮盖范围').check()
    await click('查看原图')
    assert(await btn('复制打码图').isDisabled())
    assert(await btn('导出这一张').isDisabled())
    await click('返回遮盖预览')
    // Use a real ClipboardItem but intercept writes to avoid changing the host clipboard.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          write: async (items) => {
            if (window.denyImageCopy) throw new DOMException('Denied', 'NotAllowedError')
            const image = await items[0].getType('image/png')
            window.copiedMasked = {
              types: items.flatMap((i) => Array.from(i.types)),
              bytes: Array.from(new Uint8Array(await image.arrayBuffer())),
            }
          },
        },
      })
    })
    await click('复制打码图')
    await see('已复制打码图')
    const copied = await page.evaluate(() => window.copiedMasked)
    assert.deepEqual(copied.types, ['image/png'])
    await page.evaluate(() => {
      window.denyImageCopy = true
    })
    await click('复制打码图')
    await see('浏览器未能复制图片')
    const out = await download('导出这一张')
    assert(Buffer.from(copied.bytes).equals(out))
    console.log('PASS review before copy, masked PNG bytes match export, denied clipboard fallback')
    const rgba = await page.evaluate(
      async (url) => {
        const i = new Image()
        i.src = url
        await i.decode()
        const c = document.createElement('canvas')
        c.width = i.width
        c.height = i.height
        const ctx = c.getContext('2d')
        ctx.drawImage(i, 0, 0)
        return [
          [54, 35],
          [653, 116],
          [600, 400],
        ].map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data))
      },
      'data:image/png;base64,' + out.toString('base64'),
    )
    assert.deepEqual(rgba, [
      [25, 35, 65, 255],
      [25, 35, 65, 255],
      [255, 255, 255, 255],
    ])
    await page.getByRole('button', { name: /第 2 张/ }).click()
    await click('遮顶栏')
    await page.getByLabel('已检查这张图的遮盖范围').check()
    const all = await download('打包全部 · 已核对 2 / 2')
    assert.equal(Object.keys(unzipSync(all)).length, 2)
  })
  console.log('unwanted requests', net, 'page errors', errors)
  assert.equal(net.length, 0)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
