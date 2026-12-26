import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { unzipSync } from 'fflate'
import jsQR from 'jsqr'
import { hosted } from '../lib/catalog.ts'
import assert from 'node:assert/strict'

const root = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['localhost', '127.0.0.1'].includes(new URL(root).hostname)) throw new Error('Loopback tests only')
mkdirSync('work/screens', { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
const errors = []
const posts = []
const page = await browser.newPage({
  locale: 'zh-CN',
  viewport: { width: 375, height: 812 },
  acceptDownloads: true,
})
page.setDefaultTimeout(20000)
const button = (label) => page.getByRole('button', { name: label, exact: true })
const click = (label) => button(label).click()
const see = (t, timeout = 15000) => page.getByText(t, { exact: false }).first().waitFor({ timeout })
const capture = (name) => page.screenshot({ path: 'work/screens/v2-' + name + '.png', fullPage: true })
const nav = async (route) => {
  const res = await page.goto(root + route, { waitUntil: 'domcontentloaded' })
  assert.equal(res.status(), 200)
  await page.locator('main').waitFor()
}
const fit = async (label, widths = [320, 375, 768, 1150]) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 820 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(over <= 1, label + ' mobile overflow ' + over + ' at ' + width)
  }
  await page.setViewportSize({ width: 375, height: 812 })
}
const file = async (action) => {
  const [download] = await Promise.all([page.waitForEvent('download'), action()])
  return readFileSync(await download.path())
}
const demo = async (tool, match) => {
  await nav('/try?tool=' + tool)
  await see(match)
  assert.equal(await page.locator('nav.demo-nav a').count(), 6)
  assert.equal(await page.locator('.demo-summary a').getAttribute('href'), '/' + tool)
  await fit(tool)
}
page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)))
page.on('request', (r) => {
  const url = new URL(r.url())
  if (url.pathname.startsWith('/api/') || r.method() !== 'GET')
    posts.push([r.method(), url.pathname.slice(0, 54)])
})
try {
  // Intercept OS sharing on this local fixture. No recipient or external app is contacted.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload) => {
        window.__mockShare = payload
      },
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__mockCopy = text
        },
      },
    })
  })
  await nav('/')
  await see('试用示例')
  assert.equal(await page.locator('.product').count(), 6)
  await fit('home')
  await capture('home-mobile')
  await page.setViewportSize({ width: 1280, height: 890 })
  await capture('home')
  console.log('PASS home')
  await nav('/share?tool=mask&extra=private-test#r=demo-not-for-publication')
  await page.getByLabel('转发介绍').waitFor()
  await page.waitForFunction(() => document.querySelector('textarea')?.value.includes('/mask'))
  const copy = await page.getByLabel('转发介绍').inputValue()
  assert.ok(copy.includes(root + '/mask'))
  assert.doesNotMatch(copy, /private-test|demo-not-for-publication|#r=/)
  await click('复制介绍')
  assert.equal(await page.evaluate(() => window.__mockCopy), copy)
  await click('系统分享')
  const shared = await page.evaluate(() => window.__mockShare)
  assert.equal(shared.url, root + '/mask')
  assert.ok(!JSON.stringify(shared).includes('private-test'))
  await page.getByLabel('推荐给朋友').selectOption('home')
  await fit('share')
  await capture('share')
  for (const [shape, name] of [
    ['竖', 'share-mobile'],
    ['横', 'share'],
  ]) {
    await click(shape + '版')
    const bytes = await file(() => page.getByRole('link', { name: '保存' + shape + '版配图' }).click())
    assert.ok(bytes.equals(readFileSync('public/' + name + '.png')))
    const pixels = await page.evaluate(
      async (url) => {
        const img = new Image()
        img.src = url
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const side = 245
        const data = ctx.getImageData(
          canvas.width - side - 40,
          canvas.height - side - 20,
          side,
          side,
        ).data
        let raw = ''
        for (let i = 0; i < data.length; i += 8000)
          raw += String.fromCharCode(...data.subarray(i, i + 8000))
        return btoa(raw)
      },
      'data:image/png;base64,' + bytes.toString('base64'),
    )
    const decoded = jsQR(new Uint8ClampedArray(Buffer.from(pixels, 'base64')), 245, 245)
    assert.equal(decoded?.data, hosted + '/')
  }
  const kit = unzipSync(
    await file(() => page.getByRole('link', { name: '下载两张配图和介绍文案' }).click()),
  )
  assert.equal(Object.keys(kit).length, 3)
  for (const [item, path] of [
    ['介绍.txt', 'docs/share.txt'],
    ['横版.png', 'public/share.png'],
    ['竖版.png', 'public/share-mobile.png'],
  ])
    assert.ok(Buffer.from(kit['顺手铺-' + item]).equals(readFileSync(path)))
  console.log('PASS share destinations, mock OS sharing, both QR codes and ZIP contents')
  await demo('pick', '周末去哪儿玩')
  assert.equal(await page.getByText('投票结果', { exact: true }).count(), 0)
  await click('去海边看日落')
  await click('提交选择')
  await see('4 人参与')
  await see('3 票 · 75%')
  await capture('try-pick')
  await click('重置示例')
  await see('投后看结果')
  console.log('PASS local blind poll and reset')
  await demo('time', '我的空闲时间')
  await click('全都有空')
  await click('提交空闲时间')
  await see('3 人已填写')
  const cal = await file(() => button('下载日历文件').first().click())
  assert.ok(cal.toString().includes('SUMMARY:一起吃顿饭'))
  console.log('PASS local schedule and ICS')
  await demo('collect', '已收 2 / 4')
  await click('模拟小夏补交')
  await see('还缺 1 份')
  await click('模拟小安补交')
  await see('名单已收齐')
  const archive = unzipSync(await file(() => click('打包下载 ZIP')))
  assert.equal(Object.keys(archive).length, 4)
  assert.ok(Buffer.from(archive['小夏_拍摄计划.txt']).toString().includes('发光的橱窗'))
  await capture('try-collect')
  console.log('PASS simulated collection, 4 sample files in ZIP')
  await demo('desk', '已完成 1 / 3')
  await page.getByRole('checkbox', { name: /带上飞盘/ }).check()
  await see('已完成 2 / 3')
  await click('白板')
  const canvas = page.locator('canvas')
  await canvas.scrollIntoViewIfNeeded()
  const b = await canvas.boundingBox()
  await page.mouse.move(b.x + 20, b.y + 40)
  await page.mouse.down()
  await page.mouse.move(b.x + 110, b.y + 60, { steps: 6 })
  await page.mouse.up()
  await see('1 / 400')
  await click('待办')
  await see('已完成 2 / 3')
  console.log('PASS tasks and drawing')
  await demo('diff', '集合通知改了哪里')
  await click('合并查看')
  await see('合并对比')
  assert.equal(await button('分享设置').count(), 0)
  console.log('PASS text review without sharing')
  await demo('mask', '本地自动识别')
  await click('本地自动识别')
  await see('个候选区域', 100000)
  await see('识别 · 二维码')
  await see('识别 · 邮箱')
  await capture('try-mask')
  console.log('PASS local masking example')
  assert.deepEqual(posts, [])
  assert.deepEqual(errors, [])
  console.log('PASS no room/API calls and no POST during all demos')
} catch (e) {
  console.error(e.message.slice(0, 370), posts.slice(-3), errors)
  await capture('failure').catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
}
