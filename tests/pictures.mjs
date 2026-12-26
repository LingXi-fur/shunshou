import { hosted } from '../lib/catalog.ts'
import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const root = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
const pages = process.env.SHUNSHOU_TEST_PAGES === '1'
if (!['127.0.0.1', 'localhost'].includes(new URL(root).hostname))
  throw new Error('Use a loopback server for fixtures')
const route = (id) => root + (pages ? '/#' : '/') + id
mkdirSync('work/screens', { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
const page = await browser.newPage({
  locale: 'zh-CN',
  viewport: { width: 1150, height: 850 },
  acceptDownloads: true,
})
page.setDefaultTimeout(14000)
const button = (label) => page.getByRole('button', { name: label, exact: true })
const click = (label) => button(label).click()
const see = (t) => page.getByText(t, { exact: false }).first().waitFor()
const field = (t) => page.getByLabel(t, { exact: false }).first()
const build = async (count = 1) => {
  await page.locator('.photo-build').click()
  await page
    .locator('.photo-output')
    .nth(count - 1)
    .waitFor()
}
const add = (...files) => page.locator('.photo-add input').setInputFiles(files)
const file = async (name) => {
  const [download] = await Promise.all([page.waitForEvent('download'), click(name)])
  const data = readFileSync(await download.path())
  return { name: download.suggestedFilename(), data }
}
const fit = async (label, widths = [320, 375, 768, 821, 1024, 1150]) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 820 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const extra = await page.evaluate(() =>
      Math.max(
        ...[document.documentElement, ...document.querySelectorAll('dialog[open]')].map(
          (d) => d.scrollWidth - d.clientWidth,
        ),
      ),
    )
    assert.ok(extra <= 1, label + ' overflows by ' + extra + ' at ' + width)
  }
}
const screen = (id) =>
  page.screenshot({
    path: 'work/screens/' + (pages ? 'pages-' : '') + 'pictures-' + id + '.png',
    fullPage: true,
  })
function fixture(name, w, h, color) {
  const canvas = createCanvas(w, h),
    g = canvas.getContext('2d')
  if (typeof color === 'function') color(g, w, h)
  else {
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
  }
  return { name, mimeType: 'image/png', buffer: canvas.toBuffer('image/png') }
}
function noise(ctx, w, h) {
  const pixels = ctx.createImageData(w, h)
  let v = 4389
  for (let i = 0; i < pixels.data.length; i++) {
    v = (Math.imul(1664525, v) + 1013904223) >>> 0
    pixels.data[i] = i % 4 === 3 ? 255 : v >>> 24
  }
  ctx.putImageData(pixels, 0, 0)
}
const pixel = (ctx, x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data)
const decode = async (bytes) => {
  const img = await loadImage(Buffer.from(bytes))
  const g = createCanvas(img.width, img.height).getContext('2d')
  g.drawImage(img, 0, 0)
  return { width: img.width, height: img.height, at: (x, y) => pixel(g, x, y) }
}
const red = fixture('第10张.png', 320, 160, '#f00000')
const blue = fixture('第2张.png', 160, 320, '#0000f0')
const noisy = fixture('大小测试.png', 850, 660, noise)
const unexpected = [],
  errors = []
page.on('request', (r) => {
  const u = new URL(r.url())
  if (u.protocol === 'blob:' || u.protocol === 'data:') return
  if (
    r.method() !== 'GET' ||
    u.origin !== new URL(root).origin ||
    (pages && !u.pathname.startsWith(new URL(root).pathname + '/')) ||
    u.pathname.includes('/api/') ||
    u.href.includes('大小测试') ||
    u.href.includes(encodeURIComponent('大小测试'))
  )
    unexpected.push([r.method(), u.pathname.slice(0, 48)])
})
page.on('pageerror', (e) => errors.push(e.message.slice(0, 130)))
async function render(bytes, checks) {
  const pdf = await getDocument({ data: new Uint8Array(bytes) }).promise
  try {
    assert.equal(pdf.numPages, checks.length)
    for (const [i, verify] of checks.entries()) {
      const sheet = await pdf.getPage(i + 1)
      const viewport = sheet.getViewport({ scale: 0.5 })
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
      const ctx = canvas.getContext('2d')
      await sheet.render({ canvas, canvasContext: ctx, viewport }).promise
      const w = canvas.width,
        h = canvas.height
      verify(w, h, pixel(ctx, w >> 1, h >> 1), pixel(ctx, 3, 3))
      assert.equal((await sheet.getTextContent()).items.length, 0)
    }
  } finally {
    await pdf.destroy()
  }
}
try {
  await page.goto(route('compress'))
  await click('用示例试试')
  await page.locator('.photo-item').nth(2).waitFor()
  await fit('compression')
  await screen('sample')
  await click('清空')
  await add(noisy, noisy, { name: '坏图.png', mimeType: 'image/png', buffer: Buffer.from('oops') })
  await see('坏图.png')
  assert.equal(await page.locator('.photo-item').count(), 2)
  await field('每张上限').fill('45')
  await build(2)
  const thumbs = await page.locator('.photo-output img').evaluateAll(async (elements) => {
    await Promise.all(elements.map((el) => el.decode()))
    return elements.map((el) => Math.max(el.naturalWidth, el.naturalHeight))
  })
  assert.equal(thumbs.length, 2)
  assert.ok(thumbs.every((n) => n > 0 && n <= 144))
  const help = await page.getByText('处理结果有问题？反馈给我们').getAttribute('href')
  assert.equal(help, (pages ? hosted : '') + '/feedback?tool=compress')
  const archive = unzipSync((await file('打包下载 ZIP')).data)
  assert.deepEqual(Object.keys(archive), ['大小测试-处理后.jpg', '大小测试-处理后-2.jpg'])
  for (const bytes of Object.values(archive)) {
    assert.ok(
      bytes.length <= 45000 && bytes.length >= 2500,
      'unexpected compressed size ' + bytes.length,
    )
    const small = await decode(bytes)
    assert.ok(small.width <= 850 && small.height <= 660)
    assert.ok(Math.abs(small.width / small.height - 850 / 660) < 0.02)
  }
  await page.locator('.photo-results').getByRole('button', { name: '预览', exact: true }).first().click()
  const originalPreview = page.getByRole('dialog').getByAltText('成品')
  await originalPreview.waitFor()
  assert.ok(
    await originalPreview.evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth > 144
    }),
  )
  await click('原图')
  await click('放大查看')
  await fit('zoom', [320, 1150])
  await click('关闭')
  await field('尺寸处理').selectOption('crop')
  await field('每张上限').fill('1')
  await buildFailure('指定像素下无法满足')
  await click('清空')
  await add(red)
  await see('第10张.png')
  await field('每张上限').fill('90')
  await field('宽度 (px)').fill('200')
  await field('高度 (px)').fill('200')
  await field('尺寸处理').selectOption('pad')
  await build()
  let img = await decode((await file('下载')).data)
  assert.deepEqual([img.width, img.height], [200, 200])
  assert.ok(img.at(80, 6)[1] > 238 && img.at(100, 100)[1] < 20)
  await field('保存格式').selectOption('png')
  await build()
  img = await decode((await file('下载')).data)
  assert.equal(img.at(80, 6)[3], 0)
  await field('尺寸处理').selectOption('crop')
  await build()
  img = await decode((await file('下载')).data)
  assert.deepEqual(img.at(80, 6), [240, 0, 0, 255])
  await field('保存格式').selectOption('webp')
  await build()
  const web = await file('下载')
  assert.ok(web.name.endsWith('.webp'))
  assert.equal(web.data.subarray(8, 12).toString(), 'WEBP')
  // Exercise browsers whose native canvas silently emits PNG for a WebP request.
  await page.evaluate(() => {
    const native = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (receive, type, q) {
      return native.call(this, receive, type === 'image/webp' ? 'image/png' : type, q)
    }
    const WorkerClass = window.Worker
    window.codecStarts = 0
    window.codecStops = 0
    window.Worker = class extends WorkerClass {
      constructor(...args) {
        super(...args)
        window.codecStarts++
      }
      terminate() {
        window.codecStops++
        return super.terminate()
      }
    }
  })
  await field('尺寸处理').selectOption('pad')
  await build()
  const fallback = await file('下载')
  assert.equal(fallback.data.subarray(8, 12).toString(), 'WEBP')
  assert.ok(fallback.data.length <= 90000)
  img = await decode(fallback.data)
  assert.equal(img.at(12, 8)[3], 0)
  assert.ok(img.at(100, 100)[0] > 230)
  assert.deepEqual(await page.evaluate(() => [window.codecStarts, window.codecStops]), [1, 1])
  await field('尺寸处理').selectOption('crop')
  let start, release
  const reached = new Promise((r) => {
    start = r
  })
  const hold = new Promise((r) => {
    release = r
  })
  const match = '**/engine/webp-worker.mjs'
  await page.route(match, async (route) => {
    start()
    await hold
    await route.abort().catch(() => {})
  })
  try {
    await page.locator('.photo-build').click()
    let timer
    try {
      await Promise.race([
        reached,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('WebP worker was not requested')), 7000)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
    await click('取消')
    await see('已取消，未更改原文件')
    assert.deepEqual(await page.evaluate(() => [window.codecStarts, window.codecStops]), [2, 2])
    assert.equal(await page.locator('.photo-output').count(), 0)
  } finally {
    release()
    await page.unroute(match)
  }
  console.log('PASS WebP compatibility encoder, transparency, worker cleanup and cancellation')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await click('复制设置链接')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.equal(
    copied,
    root +
      (pages ? '/' : '/compress') +
      '?kb=90&format=webp&fit=crop&w=200&h=200' +
      (pages ? '#compress' : ''),
  )
  console.log(
    'PASS batch decoding, duplicate ZIP names, byte limits, exact size, pad, alpha, crop, WebP and safe preset link',
  )
  await add(blue)
  await see('第2张.png')
  await click('拼长图')
  await see('拼接设置')
  assert.equal(await page.locator('.photo-item').count(), 2)
  await field('统一宽度').fill('200')
  await field('图片间距').fill('10')
  await field('上裁').first().fill('40')
  await build()
  img = await decode((await file('下载')).data)
  assert.deepEqual([img.width, img.height], [200, 485])
  assert.deepEqual(img.at(4, 6), [240, 0, 0, 255])
  assert.deepEqual(img.at(4, 79), [255, 255, 255, 255])
  assert.deepEqual(img.at(17, 98), [0, 0, 240, 255])
  await click('左右拼接')
  assert.equal(await field('左裁').inputValue(), '0')
  await click('按文件名')
  await click('顺时针旋转第 1 张')
  await field('统一高度').fill('150')
  await field('背景').selectOption('clear')
  await build()
  img = await decode((await file('下载')).data)
  assert.deepEqual([img.width, img.height], [610, 150])
  assert.deepEqual(img.at(9, 18), [0, 0, 240, 255])
  assert.equal(img.at(305, 130)[3], 0)
  assert.deepEqual(img.at(460, 9), [240, 0, 0, 255])
  await fit('stitched')
  await click('顺时针旋转第 1 张')
  await click('下移第 1 张')
  await click('图片转 PDF')
  await see('PDF 设置')
  await field('整份上限').fill('40')
  await build()
  const pdf = await file('下载')
  assert.ok(pdf.name.endsWith('.pdf') && pdf.data.length <= 40000)
  assert.ok(!pdf.data.includes(Buffer.from('第10张')))
  await render(pdf.data, [
    (w, h, center, corner) => {
      assert.ok(w > h && center[0] > 235 && center[2] < 8 && corner[2] > 250)
    },
    (w, h, center, corner) => {
      assert.ok(w < h && center[2] > 235 && center[0] < 8 && corner[0] > 250)
    },
  ])
  await click('预览')
  await page.getByRole('dialog').getByRole('button', { name: '查看下一张' }).click()
  await page.getByAltText('第 2 页').waitFor()
  await fit('preview')
  await click('关闭')
  await field('纸张大小').selectOption('image')
  await build()
  await render((await file('下载')).data, [
    (w, h, center, corner) => {
      assert.equal(w, 2 * h)
      assert.ok(corner[2] < 8 && center[0] > 235)
    },
    (w, h, center, corner) => {
      assert.equal(2 * w, h)
      assert.ok(corner[0] < 8 && center[2] > 235)
    },
  ])
  await field('整份上限').fill('1')
  await buildFailure('大小上限过低')
  console.log(
    'PASS batch reuse, visible crop, rotation, numeric ordering, gap, alpha, two PDF pages rendered independently with correct colors, order and geometry',
  )

  await click('拼长图')
  await click('上下拼接')
  await click('清空')
  const snap = (top) =>
    fixture('截屏' + top + '.png', 384, 640, (g) => {
      for (let row = 0; row < 160; row++)
        for (let col = 0; col < 96; col++) {
          const k = (((row + top + 17) * 22861 + (col + 139) * 28559) ^ ((row + top) * col * 29)) >>> 0
          g.fillStyle = 'rgb(' + (k % 241) + ',' + ((k >> 3) % 231) + ',' + ((k >> 7) % 211) + ')'
          g.fillRect(col * 4, row * 4, 4, 4)
        }
    })
  await add(snap(0), snap(120))
  await click('识别重叠')
  await see('第 2 张顶部裁 160 px')
  assert.equal(await page.getByLabel('上裁 (px)').nth(1).inputValue(), '0')
  await click('应用建议')
  assert.equal(await page.getByLabel('上裁 (px)').nth(1).inputValue(), '160')
  await field('统一宽度').fill('384')
  await field('图片间距').fill('0')
  await build()
  img = await decode((await file('下载')).data)
  assert.deepEqual([img.width, img.height], [384, 1120])
  const second = await decode(snap(120).buffer)
  assert.deepEqual(img.at(100, 655), second.at(100, 175))
  await click('撤销上次裁剪')
  assert.equal(await page.getByLabel('上裁 (px)').nth(1).inputValue(), '0')
  await click('清空')
  const offsetSnap = (start) =>
    fixture('画面' + start + '.png', 384, 640, (g) => {
      for (let y = 0; y < 640; y++) {
        const t = y + start
        g.fillStyle =
          'rgb(' +
          ((t * 39) % 223) +
          ',' +
          Math.round(Math.abs(Math.sin(t * 1.72)) * 202) +
          ',' +
          ((t * t) % 189) +
          ')'
        g.fillRect(0, y, 384, 1)
      }
    })
  await add(offsetSnap(0), offsetSnap(477))
  await click('识别重叠')
  await see('第 2 张顶部裁 163 px')
  await click('忽略')
  await click('清空')
  await add(red, red)
  await page.locator('.common-cuts summary').click()
  await field('顶部 (px)').fill('15')
  await field('底部 (px)').fill('20')
  await click('批量裁剪')
  assert.equal(await page.getByLabel('上裁 (px)').nth(1).inputValue(), '15')
  assert.equal(await page.getByLabel('下裁 (px)').nth(0).inputValue(), '20')
  assert.equal(await page.getByLabel('上裁 (px)').nth(0).inputValue(), '0')
  assert.equal(await page.getByLabel('下裁 (px)').nth(1).inputValue(), '0')
  await click('撤销上次裁剪')
  await click('识别重叠')
  await see('没有找到足够明确的重叠')
  assert.equal(await button('应用建议').count(), 0)
  console.log(
    'PASS suggestion only, pixel overlap verified, batch trim with endcaps, undo and abstention',
  )
  await page.goto(copied)
  await field('宽度 (px)').waitFor()
  assert.equal(await field('每张上限').inputValue(), '90')
  assert.equal(await field('保存格式').inputValue(), 'webp')
  assert.equal(await field('高度 (px)').inputValue(), '200')
  assert.equal(await page.locator('.photo-item').count(), 0)
  await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 120
    c.height = 72
    const file = new File([await new Promise((r) => c.toBlob(r))], '粘贴.png', { type: 'image/png' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    document.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, cancelable: true, bubbles: true }),
    )
  })
  await see('粘贴.png')
  await click('清空')
  const portrait = fixture('构图.png', 200, 400, (g) => {
    g.fillStyle = 'red'
    g.fillRect(0, 0, 200, 200)
    g.fillStyle = 'blue'
    g.fillRect(0, 200, 200, 200)
  })
  await add(portrait, portrait)
  await field('保存格式').selectOption('png')
  await page.getByRole('slider', { name: '裁切位置' }).press('Home')
  await click('查看下一张')
  await page.getByRole('slider', { name: '裁切位置' }).press('End')
  await build(2)
  const cropped = Object.values(unzipSync((await file('打包下载 ZIP')).data))
  assert.deepEqual((await decode(cropped[0])).at(120, 175), [255, 0, 0, 255])
  assert.deepEqual((await decode(cropped[1])).at(120, 20), [0, 0, 255, 255])
  await click('清空')
  await add(...Array.from({ length: 25 }, () => red))
  await see('剩余 1 张未添加')
  assert.equal(await page.locator('.photo-item').count(), 24)
  await field('尺寸处理').selectOption('auto')
  await field('保存格式').selectOption('jpg')
  await build(24)
  const listSize = await page.locator('.photo-output img').evaluateAll(async (els) => {
    await Promise.all(els.map((i) => i.decode()))
    return els.map((i) => [i.naturalWidth, i.naturalHeight])
  })
  assert.equal(listSize.length, 24)
  assert.ok(listSize.every(([w, h]) => w <= 144 && h <= 144))
  const many = unzipSync((await file('打包下载 ZIP')).data)
  assert.equal(Object.keys(many).length, 24)
  assert.equal((await decode(Object.values(many)[23])).width, 320)
  await click('清空')
  console.log('PASS 24 bounded thumbnails and 24 individual, larger output files')
  if (!pages) {
    for (const id of ['compress', 'pdf', 'stitch']) {
      await page.goto(root + '/try?tool=' + id)
      await page.locator('.photo-item').nth(2).waitFor()
      await build(id === 'compress' ? 3 : 1)
      await click('重置示例')
      await page.locator('.photo-item').nth(2).waitFor()
      assert.equal(await page.locator('.photo-results').count(), 0)
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(unexpected, [])
  console.log(
    'PASS clipboard, presets, 24-image cap, responsive studio, no app upload or external traffic' +
      (pages ? ' (GitHub Pages)' : ' including three demos'),
  )
} catch (e) {
  await screen('fail').catch(() => {})
  console.error('Visible state', (await page.locator('main').innerText()).slice(-440))
  throw e
} finally {
  await browser.close()
}

async function buildFailure(message) {
  await page.locator('.photo-build').click()
  await see(message)
  assert.equal(await page.locator('.photo-output').count(), 0)
}
