import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const root = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['localhost', '127.0.0.1'].includes(new URL(root).hostname)) throw new Error('Loopback only')
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || undefined,
  args: ['--renderer-process-limit=1'],
})
const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 375, height: 820 } })
const day = 86_400_000
let reads = 0
const errors = []
page.on('pageerror', (e) => errors.push(e.message.slice(0, 90)))
page.setDefaultTimeout(14000)
try {
  // Only this page sees synthetic visibility and time. Keep the real network
  // loopback-only and intercept reads so the test needs no stored room.
  await page.addInitScript(() => {
    let hidden = false,
      shift = 0
    const now = Date.now,
      later = window.setTimeout,
      cancel = window.clearTimeout
    const pending = new Map()
    Date.now = () => now() + shift
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    window.testVisibility = (isHidden, ms) => {
      hidden = isHidden
      shift = ms
      document.dispatchEvent(new Event('visibilitychange'))
    }
    window.timers = () => Array.from(pending.values())
    window.setTimeout = (fn, ms, ...args) => {
      if (typeof fn !== 'function' || ms < 5000) return later(fn, ms, ...args)
      const id = later(
        (...params) => {
          pending.delete(id)
          fn(...params)
        },
        ms,
        ...args,
      )
      pending.set(id, ms)
      return id
    }
    window.clearTimeout = (id) => {
      pending.delete(id)
      cancel(id)
    }
  })
  const id = 'a'.repeat(24)
  const sample = {
    id,
    title: '测试用收集箱',
    kind: 'collect',
    closed: false,
    admin: false,
    config: { limit: 1, roster: [] },
    items: [],
    count: 0,
    revision: 'r1',
  }
  await page.route(root + '/api/v1', async (route) => {
    const body = route.request().postDataJSON()
    assert.equal(body.op, 'read')
    reads++
    const now = Date.now()
    await route.fulfill({
      json:
        reads === 1
          ? {
              ...sample,
              created: now,
              expires: now + 30 * day,
              config: { ...sample.config, due: now + 60000 },
            }
          : { unchanged: true },
    })
  })
  await page.goto(root + '/collect#r=' + id + '.' + 'b'.repeat(48))
  await page.getByText(sample.title, { exact: true }).first().waitFor()
  await page.getByText('单份 ≤', { exact: false }).first().waitFor()
  await page.waitForFunction(
    () =>
      window.timers().includes(9000) &&
      window.timers().includes(2147000000) &&
      window.timers().some((n) => n > 30000 && n <= 60000),
  )
  assert.equal(reads, 1)
  const set = (hidden, ms) =>
    page.evaluate(([hidden, ms]) => window.testVisibility(hidden, ms), [hidden, ms])
  await set(true, 0)
  assert(!(await page.evaluate(() => window.timers())).some((n) => n >= 9000))
  await set(false, 120000)
  await page.getByText('收集已停止', { exact: false }).first().waitFor()
  await page.waitForFunction(() => window.timers().includes(9000))
  assert.equal(reads, 2)
  await set(true, 120000)
  await set(false, 31 * day)
  await page.getByText('房间已过期', { exact: true }).waitFor()
  await page.waitForFunction(() => !window.timers().includes(9000))
  assert.deepEqual(errors, [])
  console.log(
    'PASS hidden tab cancelled timers, foreground refreshed once, simulated collection due date and 30-day room expiry',
  )
  await page.goto(root + '/')
  await page.getByRole('button', { name: '最近使用' }).click()
  await page.getByRole('dialog', { name: '最近使用' }).waitFor()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  console.log('PASS pre-rendered home starts history only on request')
} finally {
  await browser.close()
}
