import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
const root = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
const path = process.env.SS_TEST_ADMIN_HTML || 'outputs/inbox/index.html'
if (!['localhost', '127.0.0.1'].includes(new URL(root).hostname)) throw new Error('Loopback only')
if (!existsSync(path)) {
  console.log('SKIP inbox UI. Generate a local-only test inbox file first.')
  process.exit(0)
}
const html = readFileSync(path, 'utf8')
assert.ok(
  html.includes('href="' + root + '/inbox#owner='),
  'Use a local test key matching the loopback URL',
)
const key = html.match(/#owner=([0-9a-f]{48})/)[1]
const tag = 'fixture-' + randomBytes(4).toString('hex')
const active = new Set()
const api = async (op, payload) => {
  const r = await fetch(root + '/api/v1', {
    method: 'POST',
    headers: { 'X-Shunshou': '1', 'Content-Type': 'application/json', Origin: root },
    body: JSON.stringify({ op, ...payload }),
  })
  assert.equal(r.status, 200, 'Test inbox configuration or request error')
  return r.json()
}
let browser
try {
  const first = await api('feedback', {
    data: { tool: 'mask', category: '功能建议', message: '=1+1, "CSV" ' + tag },
  })
  active.add(first.id)
  const second = await api('feedback', {
    data: { tool: 'desk', category: '遇到问题', message: '示例提交 ' + tag },
  })
  active.add(second.id)
  const { notes } = await api('inbox', { key })
  const last = notes.find((r) => r.id === second.id)
  assert.ok(last)
  const next = await api('inbox', { key, data: { created: last.created, id: last.id } })
  assert.ok(!next.notes.some((n) => n.id === last.id))
  assert.ok(
    next.notes.every((n) => n.created < last.created || (n.created === last.created && n.id < last.id)),
  )
  const numeric = await api('inbox', { key, data: last.created })
  assert.ok(numeric.notes.every((n) => n.created < last.created))
  browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
  const p = await browser.newPage({ viewport: { width: 375, height: 812 }, locale: 'zh-CN' })
  p.setDefaultTimeout(18000)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const file = async (name) => {
    const [dl] = await Promise.all([p.waitForEvent('download'), btn(name).click()])
    return readFileSync(await dl.path(), 'utf8')
  }
  await p.goto(root + '/inbox#owner=' + key, { waitUntil: 'domcontentloaded' })
  const search = p.getByLabel('搜索反馈')
  await search.waitFor()
  assert.ok(!p.url().includes('#'))
  await search.fill(tag)
  assert.equal(await p.locator('article').count(), 2)
  await p.getByLabel('按工具筛选').selectOption('mask')
  await p.getByLabel('按类型筛选').selectOption('功能建议')
  assert.equal(await p.locator('article').count(), 1)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  const content = await file('导出 CSV')
  assert.ok(content.includes("'=1+1") && content.includes(first.id))
  assert.ok(!content.includes(second.id) && !content.includes(key))
  const data = await file('导出 JSON')
  assert.equal(JSON.parse(data).length, 1)
  assert.equal(JSON.parse(data)[0].message, '=1+1, "CSV" ' + tag)
  assert.ok(!data.includes(key))
  await p.getByLabel('按类型筛选').selectOption('遇到问题')
  await p.getByText('已加载的反馈里没有匹配项').waitFor()
  await btn('清空筛选').click()
  await search.fill(first.id)
  const receipt = p.locator('article').filter({ hasText: first.id })
  await receipt.getByRole('button', { name: '删除这条反馈' }).click()
  await btn('删除反馈').click()
  await receipt.waitFor({ state: 'detached' })
  assert.ok(!(await api('inbox', { key })).notes.some((n) => n.id === first.id))
  active.delete(first.id)
  await p.reload()
  await p.getByText('请从私有管理文件打开收件箱。').waitFor()
  assert.equal(await p.locator('article').count(), 0)
  console.log(
    'PASS inbox filtering, pagination, isolated downloads, removal, fragment cleared and refresh locks',
  )
} catch (e) {
  console.error(e.message.replace(/[a-f0-9]{20,}/gi, '[redacted]').slice(0, 340))
  process.exitCode = 1
} finally {
  await browser?.close()
  for (const item of active) await api('discard', { key, item })
}
