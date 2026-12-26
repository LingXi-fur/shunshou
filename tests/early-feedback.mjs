import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const root = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
if (!['localhost', '127.0.0.1'].includes(new URL(root).hostname)) throw new Error('Loopback only')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
let resume
const ready = new Promise((r) => (resume = r))
try {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 375, height: 812 } })
  page.setDefaultTimeout(15000)
  let scripts = 0
  const submitted = []
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (req.resourceType() === 'script') {
      scripts++
      await ready
    }
    if (req.url() === root + '/api/v1' && req.method() === 'POST') {
      submitted.push(req.postDataJSON())
      return route.fulfill(
        submitted.length === 1
          ? { status: 503, json: { message: '临时故障，稍后重试' } }
          : { status: 200, json: { id: 'sample-receipt' } },
      )
    }
    return route.continue()
  })
  await page.goto(root + '/feedback?tool=pick', { waitUntil: 'commit' })
  const area = page.locator('textarea')
  const button = page.getByRole('button', { name: '提交反馈', exact: true })
  const early = '网络慢时提前填写'
  await area.fill(early)
  assert.ok(scripts > 0)
  assert.equal(await area.inputValue(), early)
  assert.equal(await button.isDisabled(), true)
  resume()
  await page.waitForLoadState('load')
  await page.waitForFunction(() => document.querySelector('select')?.value === 'pick')
  assert.equal(await area.inputValue(), early)
  assert.equal(await button.isDisabled(), false)
  await page.getByText(early.length + ' / 1200').waitFor()
  await button.click()
  await page.getByText('临时故障，稍后重试').waitFor()
  assert.equal(await area.inputValue(), early)
  await button.click()
  await page.getByText('收到，谢谢你').waitFor()
  assert.equal(submitted.length, 2)
  for (const entry of submitted)
    assert.deepEqual(entry, {
      op: 'feedback',
      data: { category: '遇到问题', tool: 'pick', message: early },
    })
  await page.getByRole('button', { name: '再写一条' }).click()
  assert.equal(await area.inputValue(), '')
  assert.ok(await button.isDisabled())
  await area.fill('    ')
  assert.ok(await button.isDisabled())
  await area.fill('下一条')
  assert.ok(await button.isEnabled())
  console.log(
    'PASS pre-hydration input survived, correct source, retry preserved text and reset cleared it',
  )
} finally {
  resume()
  await browser.close()
}
