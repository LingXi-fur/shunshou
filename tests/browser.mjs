import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
const origin = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname))
  throw new Error('Run UI fixtures on loopback only')
mkdirSync('work/screens', { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || undefined,
  headless: true,
})
const issues = []
const make = async (mobile) => {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1150, height: 850 },
    locale: 'zh-CN',
    timezoneId: mobile ? 'Europe/London' : 'Asia/Shanghai',
    acceptDownloads: true,
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12500)
  page.on('pageerror', (err) => issues.push(err.message.slice(0, 180)))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text().slice(0, 150))
  })
  return page
}
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const visible = async (p, txt) => p.getByText(txt, { exact: false }).first().waitFor({ state: 'visible' })
const snap = (p, name) => p.screenshot({ path: 'work/screens/' + name + '.png', fullPage: true })
const goto = async (p, path) => {
  await p.goto(path.startsWith('/') ? origin + path : path, { waitUntil: 'domcontentloaded' })
  await p.locator('main').waitFor()
}
const click = async (p, label) => btn(p, label).click()
const checks = []
let page,
  other,
  group = ''
function checkWidth(p) {
  return p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
}
async function share() {
  await click(page, '邀请参与')
  const modal = page.getByRole('dialog')
  const input = modal.locator('input')
  await input.waitFor()
  const link = await input.inputValue()
  await modal.locator('img').waitFor()
  assert.ok(link.includes('#r=') && page.url() !== link)
  await click(page, '关闭')
  await goto(other, link)
  await visible(other, '参与者')
  assert.ok(await checkWidth(other), 'participant page overflows')
  return link
}
async function destroy() {
  await click(page, '管理')
  await click(page, '解散并清除房间')
  await click(page, '解散房间')
  await page.waitForURL((url) => !url.hash && url.pathname !== '/')
  await page.locator('.page-heading').waitFor()
}
async function run(name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return
  group = name
  try {
    await fn()
    checks.push(name)
    console.log('PASS', name)
  } catch (e) {
    await snap(page, name + '-error')
    await snap(other, name + '-guest-error')
    console.log('FAIL', name, String(e.message).slice(0, 320))
    console.log('owner', (await page.locator('body').innerText()).slice(0, 320))
    console.log('guest', (await other.locator('body').innerText()).slice(0, 240))
    process.exitCode = 1
  } finally {
    if (/\#r=/.test(page.url())) {
      try {
        await page.evaluate(async () => {
          const key = new URLSearchParams(location.hash.slice(1)).get('r')
          await fetch('/api/v1', {
            method: 'POST',
            headers: { 'x-shunshou': '1', 'content-type': 'application/json' },
            body: JSON.stringify({ op: 'delete', key, client: '0'.repeat(48) }),
          })
        })
      } catch {}
    }
    await other.goto('about:blank')
  }
}
try {
  page = await make(false)
  other = await make(true)
  await run('pick', async () => {
    await goto(page, '/pick')
    await page.getByPlaceholder('例如，哪张更适合做头像？').fill('今天选哪杯？')
    await page.getByLabel('选项 1', { exact: true }).fill('柠檬茶')
    await page.getByLabel('选项 2', { exact: true }).fill('冰美式')
    await click(page, '发起投票')
    await share()
    assert.equal(await other.getByText('投票结果').count(), 0)
    await click(other, '柠檬茶')
    await click(other, '提交选择')
    await visible(other, '你选了 柠檬茶')
    await click(page, '立即同步')
    await visible(page, '1 票 · 100%')
    await snap(other, 'pick-results-mobile')
    await click(other, '修改选择')
    await click(other, '冰美式')
    await click(other, '更新选择')
    await visible(other, '你选了 冰美式')
    await click(page, '管理')
    await click(page, '停止编辑')
    await visible(page, '已停止编辑')
    await destroy()
  })
  await run('time', async () => {
    await goto(page, '/time')
    await page.getByPlaceholder('例如，周末一起吃饭').fill('周末饭局')
    await click(page, '加入候选')
    await click(page, '创建时间表')
    await share()
    assert.notEqual(
      await page.getByLabel('显示时区').inputValue(),
      await other.getByLabel('显示时区').inputValue(),
    )
    await other.getByPlaceholder('房间里的人都能看到').fill('阿圆')
    await click(other, '全都有空')
    await other.getByLabel('我是必到成员', { exact: false }).check()
    await click(other, '提交空闲时间')
    await visible(other, '你已标记为必到成员')
    await click(page, '立即同步')
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      btn(page, '下载日历文件').first().click(),
    ])
    assert.ok(readFileSync(await file.path(), 'utf-8').includes('SUMMARY:周末饭局'))
    await snap(page, 'time-owner')
    await destroy()
  })
  await run('collect', async () => {
    await goto(page, '/collect')
    await page.getByPlaceholder('例如，课程作业 · 第四周').fill('交一段文字')
    await page.getByLabel('提交名单').fill('A-01\nB-02')
    await click(page, '创建收集箱')
    await share()
    assert.equal(await other.getByText('A-01', { exact: false }).count(), 0)
    await other.getByPlaceholder('按发起人给出的格式填写').fill('A-01')
    const file = '测试内容 🍎'
    await other
      .locator('input[type=file]')
      .setInputFiles({ name: '作业.txt', mimeType: 'text/plain', buffer: Buffer.from(file) })
    await click(other, '确认提交')
    await visible(other, '提交成功')
    await click(page, '立即同步')
    await visible(page, 'A-01_作业.txt')
    const [zip] = await Promise.all([page.waitForEvent('download'), click(page, '打包下载 ZIP')])
    const data = unzipSync(readFileSync(await zip.path()))
    assert.equal(Buffer.from(data['A-01_作业.txt']).toString(), file)
    await snap(other, 'collect-receipt')
    await click(other, '撤回文件')
    await click(other, '撤回提交')
    await visible(other, '还没有提交记录')
    await destroy()
  })
  await run('desk', async () => {
    await goto(page, '/desk')
    await page.getByRole('button', { name: /待办.*勾选任务/ }).click()
    await click(page, '创建待办')
    await share()
    await page.getByLabel('内容', { exact: true }).fill('买纸杯')
    await click(page, '添加待办')
    await visible(page, '买纸杯')
    await click(other, '立即同步')
    await visible(other, '买纸杯')
    await other.getByRole('checkbox').click()
    await visible(other, '已完成 1 / 1')
    await click(page, '立即同步')
    await visible(page, '已完成 1 / 1')
    await destroy()
  })
  await run('whiteboard', async () => {
    await goto(page, '/desk')
    await page.getByRole('button', { name: /白板.*一起画草图/ }).click()
    await click(page, '创建白板')
    await share()
    const rect = await page.locator('canvas').boundingBox()
    await page.mouse.move(rect.x + 10, rect.y + 10)
    await page.mouse.down()
    await page.mouse.move(rect.x + 150, rect.y + 90, { steps: 10 })
    await page.mouse.up()
    await visible(page, '1 / 400')
    await click(other, '立即同步')
    await visible(other, '1 / 400')
    const [pic] = await Promise.all([other.waitForEvent('download'), click(other, '下载画布')])
    assert.ok(readFileSync(await pic.path()).length > 300)
    await destroy()
  })
  await run('diff', async () => {
    await goto(page, '/diff')
    await click(page, '试试示例')
    await visible(page, '复制改动')
    await click(page, '分享设置')
    await click(page, '生成分享链接')
    await click(page, '分享对比')
    const input = page.getByRole('dialog').locator('input')
    const url = await input.inputValue()
    await click(page, '关闭')
    await goto(other, url)
    await visible(other, '复制改动')
    assert.ok(await checkWidth(other))
    await click(other, '合并查看')
    await visible(other, '合并对比')
    await destroy()
  })
  await run('feedback', async () => {
    await goto(page, '/feedback?tool=pick')
    await page.getByPlaceholder('比如，手机上选了两张照片', { exact: false }).fill('仅限本地界面测试')
    await click(page, '提交反馈')
    await visible(page, '收到，谢谢你')
  })
} finally {
  await browser.close()
  console.log('Completed', checks.join(','), 'Page errors', issues)
  if (issues.length) process.exitCode = 1
}
