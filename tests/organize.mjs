import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { backup, calculate, restore } from '../lib/bills.ts'
import { tools } from '../lib/common.ts'
const root = process.env.SHUNSHOU_BASE_URL || 'http://127.0.0.1:4278'
const pages = process.env.SHUNSHOU_TEST_PAGES === '1'
if (!['127.0.0.1', 'localhost'].includes(new URL(root).hostname))
  throw new Error('Use the local test origin')
const path = (id) => root + (pages ? '/#' : '/') + id
mkdirSync('work/screens', { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || undefined,
  args: ['--renderer-process-limit=1'],
})
const page = await browser.newPage({
  viewport: { width: 1160, height: 850 },
  locale: 'zh-CN',
  acceptDownloads: true,
})
page.setDefaultTimeout(15000)
const errors = [],
  unexpected = []
const by = (label) => page.getByRole('button', { name: label, exact: true })
const click = (label) => by(label).click()
const see = (t) => page.getByText(t, { exact: false }).first().waitFor()
const field = (label) => page.getByLabel(label, { exact: false }).first()
const enter = (label, t) => field(label).fill(t)
const goto = async (id) => {
  await page.goto(path(id), { waitUntil: 'domcontentloaded' })
  await page.locator('main').waitFor()
}
const copy = async (label) => {
  await page.evaluate(() => {
    window.lastCopied = null
  })
  await click(label)
  await page.waitForFunction(() => typeof window.lastCopied === 'string')
  return page.evaluate(() => window.lastCopied)
}
const file = async (label) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(label)])
  return { name: dl.suggestedFilename(), data: readFileSync(await dl.path()) }
}
const capture = async (name) => {
  if (process.env.SS_TEST_SHOTS !== '1') return
  await page.screenshot({
    path: 'work/screens/040-' + (pages ? 'p-' : 's-') + name + '.png',
    fullPage: true,
  })
}
const fit = async (name, widths = [320, 375, 768, 1160]) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 850 })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const extra = await page.evaluate(() =>
      Math.max(
        ...[document.documentElement, ...document.querySelectorAll('dialog[open]')].map(
          (e) => e.scrollWidth - e.clientWidth,
        ),
      ),
    )
    assert(extra <= 1, name + ' at ' + width + ' overflows by ' + extra)
    if (width === 375 || width === 1160) await capture(name + '-' + width)
  }
}
const checkCard = async (label, slug, multiple = false) => {
  await click(label)
  const img = page.locator('.people-poster')
  await img.waitFor()
  const dims = await img.evaluate(async (node) => {
    await node.decode()
    return [node.naturalWidth, node.naturalHeight]
  })
  assert.equal(dims[0], 1000)
  assert(dims[1] > 500 && dims[1] < 1750)
  const blob = (await file('下载当前图片')).data
  assert.equal(blob.readUInt32BE(16), 1000)
  assert.equal(blob.readUInt32BE(20), dims[1])
  if (process.env.SS_TEST_SHOTS === '1') writeFileSync('work/screens/040-' + slug + '.png', blob)
  if (multiple) {
    const zip = unzipSync((await file('打包全部图片')).data)
    assert(Object.keys(zip).length > 1)
    assert.deepEqual(Buffer.from(Object.values(zip)[0]), blob)
    await click('下一张')
    const next = (await file('下载当前图片')).data
    assert.deepEqual(Buffer.from(Object.values(zip)[1]), next)
    await click('上一张')
  }
  await click('关闭')
}
const json = async () => restore((await file('保存账本')).data.toString('utf8'))
const readBill = (name, data) =>
  page
    .locator('input[aria-label="选择账本文件"]')
    .setInputFiles({ name, mimeType: 'application/json', buffer: data })
let point = 'navigation'
page.on('pageerror', (e) => errors.push(e.message.slice(0, 114)))
page.on('request', (r) => {
  const url = new URL(r.url())
  if (['data:', 'blob:', 'about:'].includes(url.protocol)) return
  if (
    r.method() !== 'GET' ||
    url.origin !== new URL(root).origin ||
    url.pathname.startsWith('/api/') ||
    /TEST-PRIVATE|Lia011|A003/.test(decodeURIComponent(url.href))
  )
    unexpected.push([r.method(), url.pathname.slice(0, 75)])
})
try {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (v) => {
          window.lastCopied = v
        },
      },
    })
  })
  await goto('')
  await page.locator('.product').first().waitFor()
  if (pages) {
    assert.equal(await page.locator('.local-shelf a').count(), 8)
    assert.equal(await page.locator('.online-list a').count(), 4)
  } else {
    assert.equal(await page.locator('.shelf a').count(), tools.length)
    await click('名单分账')
    assert.equal(await page.locator('.shelf a').count(), 3)
    for (const [term, id] of [
      ['谁没交', 'roster'],
      ['组队', 'groups'],
      ['算账', 'split'],
      ['打码', 'mask'],
    ]) {
      await enter('搜索工具或用途', term)
      await page.locator('.shelf a[href="/' + id + '"]').waitFor()
    }
    await enter('搜索工具或用途', 'zzzUnknown')
    await click('查看全部工具')
    assert.equal(await page.locator('.shelf a').count(), 12)
  }
  await fit('home')
  console.log('PASS portal and routes')
  point = 'paste table, filename review and reminder'
  await page.locator('.shelf a[href="' + (pages ? '#' : '/') + 'roster"]').click()
  await see('应交名单')
  const expected = page.locator('textarea[aria-label="应交名单"]')
  await expected.fill('姓名\t编号\n小雨\tA003\n小夏\tB007\n小林\tC002\n小林子\tC102\n果子\tLia011')
  await page.getByLabel('首行是表头').first().check()
  await field('应交名单使用列').selectOption('1')
  await page
    .locator('input[aria-label="只读取文件名"]')
    .setInputFiles(
      ['A003_作业.docx', 'A003-补交.pdf', 'A003_C002_B007.bmp', 'C102.jpg', '@TEST-PRIVATE.txt'].map(
        (name) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('local only') }),
      ),
    )
  await see('应交 5 人，已收到 2 人')
  assert(await by('复制缺交提醒').isDisabled())
  await fit('roster')
  await click('确认归属')
  await fit('review', [320, 375, 1160])
  await page.getByRole('dialog').getByRole('button', { name: 'B007', exact: true }).click()
  await see('应交 5 人，已收到 3 人')
  const reminder = await copy('复制缺交提醒')
  assert(reminder.includes('C002') && reminder.includes('Lia011') && !reminder.includes('C102'))
  await checkCard('缺交提醒图', 'card-missing')
  const roster = (await file('导出完整 CSV')).data.toString()
  assert(roster.startsWith('\uFEFF'))
  assert(roster.includes('"重复提交","A003","1","2"'))
  assert(roster.includes('"A003_C002_B007.bmp","手动"'))
  assert(roster.includes('"\'@TEST-PRIVATE.txt"'))
  await page
    .locator('.roster-counts')
    .getByRole('button', { name: /重复提交/ })
    .click()
  await click('A003')
  await see('仅显示已归给「A003」的记录')
  assert.equal(await page.locator('.roster-line').count(), 2)
  assert(!(await copy('复制筛选结果')).includes('B007'))
  await click('显示全部记录')
  assert.equal(await page.locator('.roster-line').count(), 5)
  await page.getByRole('checkbox', { name: '忽略大小写' }).click()
  await page.getByRole('dialog', { name: '确认修改名单' }).waitFor()
  await click('取消')
  assert.equal(await page.getByRole('checkbox', { name: '忽略大小写' }).isChecked(), false)
  await click('用已收名单分组')
  await see('参与名单')
  assert.equal(await page.locator('textarea[aria-label="参与名单"]').inputValue(), 'A003\nB007\nC102')
  assert(!page.url().includes('A003'))
  console.log(
    'PASS pasted columns, duplicate filenames, ambiguous hold, manual correction, reminder, CSV and private handoff',
  )
  point = 'group management and rounds'
  await page
    .locator('textarea[aria-label="参与名单"]')
    .fill('小林、阿禾、小夏、可可、小北、小乔、小安、小宁、小林')
  await see('有重复标识')
  assert(await by('开始分组').isDisabled())
  await page.getByRole('checkbox', { name: /每个标识只参与一次/ }).check()
  await enter('固定组长', '小林、阿禾')
  await click('开始分组')
  await see('分组结果')
  assert.deepEqual(await page.locator('.team-member.leader').allTextContents(), [
    '小林 · 组长',
    '阿禾 · 组长',
  ])
  const members = async () => page.locator('.team-card .team-member').allTextContents()
  const before = await members()
  assert.equal(new Set(before).size, 8)
  await click('手动换人')
  await page.locator('.team-card').first().locator('button').first().click()
  await page.locator('.team-card').last().locator('button').first().click()
  const after = await members()
  assert.equal(after[1], before[5])
  assert.equal(after[5], before[1])
  assert.equal(after[0], before[0])
  await click('撤销换人')
  assert.deepEqual(await members(), before)
  await click('完成换人')
  await fit('groups')
  await checkCard('分组图', 'card-teams')
  const teams = (await file('导出 CSV')).data.toString()
  assert.equal(teams.trim().split('\n').length, 9)
  await click('不重复抽签')
  await enter('本轮抽几人', '3')
  await click('开始抽签')
  await see('还剩 5 人')
  await click('抽下一轮')
  await see('还剩 2 人')
  await click('抽下一轮')
  await see('已经抽完')
  assert.equal(
    new Set(
      (await file('导出 CSV')).data
        .toString()
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((v) => v.split(',')[2]),
    ).size,
    8,
  )
  await checkCard('抽签结果图', 'card-draw')
  await click('撤销上一轮')
  await see('还剩 2 人')
  await fit('draw', [320, 375, 1160])
  await click('名单核对')
  await see('应交 5 人，已收到 3 人')
  await click('用全部 5 人分组')
  await page.getByRole('dialog', { name: '替换分组名单' }).waitFor()
  await click('取消')
  await click('抽签分组')
  await see('还剩 2 人')
  await click('随机分组')
  assert.deepEqual(await members(), before)
  console.log(
    'PASS leaders, manual swap & undo, no repeat across rounds, back navigation and replacement safeguards',
  )
  point = 'multiple result pages'
  await click('修改名单')
  await click('确认清空结果')
  const many = Array.from({ length: 60 }, (_, i) => '队员' + (i + 1))
  await page.locator('textarea[aria-label="参与名单"]').fill(many.join('、'))
  await enter('分成几组', '12')
  await enter('固定组长', '')
  await click('开始分组')
  await see('分组结果')
  await checkCard('分组图', 'card-large', true)
  console.log('PASS local preview PNGs, page navigation and download all ZIP byte consistency')
  point = 'long team pages'
  await click('修改名单')
  await click('确认清空结果')
  const thousand = Array.from({ length: 1000 }, (_, i) => 'P' + String(i).padStart(4, '0'))
  await page.locator('textarea[aria-label="参与名单"]').fill(thousand.join('\n'))
  await enter('分成几组', '2')
  await click('开始分组')
  await see('分组结果')
  const original = await members()
  assert.equal(original.length, 80)
  assert.equal(await page.locator('.group-preview span').count(), 24)
  await click('手动换人')
  await page.locator('.team-card button').first().click()
  await click('下一页')
  const otherPage = await members()
  assert.equal(new Set([...original, ...otherPage]).size, 160)
  await page.locator('.team-card').last().locator('button').first().click()
  await click('上一页')
  assert.equal((await members())[0], otherPage[40])
  await click('撤销换人')
  assert.deepEqual(await members(), original)
  await click('完成换人')
  await enter('在全部组中查找', 'P0415')
  assert.deepEqual(await members(), ['P0415'])
  assert.equal((await file('导出 CSV')).data.toString().trim().split('\n').length, 1001)
  await click('查看完整名单（1000 人）')
  assert.equal(await copy('复制全部成员'), thousand.join('\n'))
  await click('关闭')
  await fit('thousand', [320, 1160])
  console.log('PASS 1000 members, 80 visible, swap across pages, search and full export')
  point = 'new book'
  await goto('split')
  await see('创建账本')
  await fit('split-start')
  await enter('账本名称', 'TEST-PRIVATE 周末小聚')
  const names = page.locator('textarea[aria-label="一起分账的人"]')
  await names.fill('甲、甲、乙')
  await click('创建账本')
  await see('成员有重名')
  await names.fill('小安、阿禾、可可、青松')
  await click('创建账本')
  await see('谁付给谁')
  await click('记一笔')
  await enter('支出金额', '100.00')
  await enter('备注', '第一餐')
  await click('青松参与分摊')
  await field('分摊方式').selectOption('shares')
  assert.equal(await field('青松的份数').inputValue(), '0')
  await field('分摊方式').selectOption('fixed')
  assert.equal(await field('青松的金额').inputValue(), '0')
  await field('分摊方式').selectOption('equal')
  assert.equal(await by('青松参与分摊').getAttribute('aria-pressed'), 'false')
  await fit('expense', [320, 375, 1160])
  await click('记下这笔')
  await see('第一餐')
  const guarded = () =>
    page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  await see('有改动，记得保存账本')
  assert.equal(await guarded(), true)
  if (pages) {
    const prompt = page.waitForEvent('dialog').then(async (d) => {
      const t = d.message()
      await d.dismiss()
      return t
    })
    await page.locator('.breadcrumbs a').first().click()
    assert.match(await prompt, /账本还有改动/)
    await page.waitForURL('**/#split')
    await see('第一餐')
  } else {
    assert.equal(await page.locator('.nav-feedback').getAttribute('target'), '_blank')
  }
  await click('记一笔')
  await enter('支出金额', '16.88')
  await field('谁垫付').selectOption('1')
  await field('分摊方式').selectOption('fixed')
  await enter('小安的金额', '2')
  await enter('青松的金额', '0')
  assert(await by('记下这笔').isDisabled())
  await click('剩余金额平分给未填成员')
  assert.equal(await field('阿禾的金额').inputValue(), '7.44')
  await click('记下这笔')
  await click('记一笔')
  await enter('支出金额', '30.01')
  await field('谁垫付').selectOption('3')
  await field('分摊方式').selectOption('shares')
  await enter('青松的份数', '0')
  await enter('可可的份数', '0.5')
  await fit('weighted', [320, 375, 1160])
  await click('记下这笔')
  await see('¥146.89')
  const first = await json()
  assert.deepEqual(
    first.entries.map((e) => e.mode),
    ['equal', 'fixed', 'shares'],
  )
  assert.equal(calculate(first).people[3].owed, 0)
  assert.equal(calculate(first).people[3].paid, 3001)
  const summary = await copy('复制结算单')
  assert(summary.includes('146.89') && summary.includes('付给'))
  await fit('ledger')
  await checkCard('结算图', 'card-bill')
  const detail = await file('导出明细 CSV')
  assert(detail.data.toString().includes('第一餐'))
  assert(detail.data.toString().includes('按份数'))
  console.log(
    'PASS equal, partial attendance, exact amounts, filling the balance, half shares, ledger summary and CSV',
  )
  point = 'settlement'
  await page
    .getByRole('button', { name: /记录.*已转给/ })
    .first()
    .click()
  await enter('已转金额', '1.01')
  await click('确认已转账')
  const paid = await json()
  assert.equal(paid.entries.at(-1).cents, 101)
  assert.equal(calculate(paid).total, 14689)
  await click('撤销登记转账')
  assert.deepEqual(await json(), first)
  await click('管理成员')
  await click('移除成员 小安')
  await see('此成员已有记录')
  await enter('新成员', '小周')
  await click('保存成员')
  const extended = await json()
  assert.equal(extended.names.length, 5)
  assert.equal(calculate(extended).people[4].balance, 0)
  await click('撤销成员修改')
  await page.getByRole('button', { name: /修改第 1 笔/ }).click()
  await enter('支出金额', '100.01')
  await click('保存修改')
  await see('¥146.90')
  await page.getByRole('button', { name: /删除第 1 笔/ }).click()
  await see('¥46.89')
  await click('撤销删除')
  await see('¥146.90')
  for (let n = 0; n < 5; n++) {
    const first = page.getByRole('button', { name: /记录.*已转给/ }).first()
    if (!(await first.isVisible())) break
    await first.click()
    await click('确认已转账')
  }
  await see('已结清')
  const settled = await file('保存账本')
  assert.equal(await guarded(), false)
  assert.equal(calculate(restore(settled.data.toString())).payments.length, 0)
  await click('切换账本')
  await click('清空并切换')
  await readBill('bad.json', Buffer.from('{"format":"shunshou-bill-v1","book":{"names":[]}}'))
  await see('2 到 40 位成员')
  await readBill(settled.name, settled.data)
  await see('已结清')
  assert.deepEqual(await json(), restore(settled.data.toString()))
  assert(!page.url().includes('TEST-PRIVATE'))
  assert.equal(
    await page.evaluate(
      () =>
        JSON.stringify(localStorage).includes('TEST-PRIVATE') ||
        JSON.stringify(sessionStorage).includes('TEST-PRIVATE'),
    ),
    false,
  )
  console.log(
    'PASS partial payment, change member, edit, delete, undo, settlement, JSON validation and restore',
  )
  point = 'large ledger and lazy details'
  await click('切换账本')
  await click('清空并切换')
  const exampleLarge = {
    title: 'TEST-PRIVATE 旅行',
    names: thousand.slice(0, 40),
    entries: Array.from({ length: 300 }, (_, i) => ({
      id: i + 1,
      mode: 'equal',
      memo: '公交车-' + String(i + 1).padStart(3, '0'),
      payer: i % 40,
      cents: 8800,
      parts: Array(40).fill(1),
    })),
  }
  await readBill('large.json', Buffer.from(backup(exampleLarge)))
  await see('公交车-300')
  assert.equal(await page.locator('.bill-log-line').count(), 20)
  assert.equal(await page.locator('.bill-portions span').count(), 0)
  await page.locator('.bill-log summary').first().click()
  await page.locator('.bill-portions span').first().waitFor()
  assert.equal(await page.locator('.bill-portions span').count(), 40)
  await click('下一页')
  await see('公交车-280')
  await enter('搜索收支明细', '公交车-017')
  await see('公交车-017')
  assert.equal(await page.locator('.bill-log-line').count(), 1)
  const largeCsv = (await file('导出明细 CSV')).data.toString()
  assert.equal(largeCsv.match(/公交车-/g)?.length, 300)
  assert.deepEqual(await json(), exampleLarge)
  await fit('large-book', [320, 1160])
  console.log('PASS 300 expenses, 40 members, lazy details, search and full export')
  point = 'local text files and quoted names'
  await goto('roster')
  await see('应交名单')
  const localText = (label, name, buffer) =>
    page
      .locator('input[aria-label="导入' + label + '"]')
      .setInputFiles({ name, mimeType: 'text/plain', buffer })
  await localText(
    '应交名单',
    'members.csv',
    Buffer.from('\uFEFF"小林",A01\r\n小林子,A02\r\n"Chen,Li",A03'),
  )
  await localText('已交名单', '名单.txt', Buffer.from('d0a1c1d60ad0a1c1d6d7d30ad0a4c3f7', 'hex'))
  await see('应交 3 人，已收到 2 人')
  await page
    .locator('.roster-counts')
    .getByRole('button', { name: /已收到/ })
    .click()
  await click('小林')
  assert.equal(await copy('复制筛选结果'), '小林')
  await click('用全部 3 人分组')
  await enter('固定组长', 'Chen,Li\n小林')
  await click('开始分组')
  await see('分组结果')
  assert.deepEqual(await page.locator('.team-member.leader').allTextContents(), [
    'Chen,Li · 组长',
    '小林 · 组长',
  ])
  console.log('PASS UTF-8 CSV, GB18030 text, exact membership and comma-containing team leaders')
  if (!pages) {
    point = 'site demos and feedback'
    for (const id of ['roster', 'groups', 'split']) {
      await goto('try?tool=' + id)
      await page.locator('.people').first().waitFor()
      assert.equal(await page.locator('nav.demo-nav a').count(), 12)
      assert.equal(await page.locator('.demo-summary a').getAttribute('href'), '/' + id)
      if (id === 'roster') await see('有 1 项同时匹配多人')
      if (id === 'groups') {
        await click('开始分组')
        await see('分组结果')
      }
      if (id === 'split') await see('¥322.50')
      await fit('demo-' + id, [320, 375, 1160])
      await goto('feedback?tool=' + id)
      await page.waitForFunction(
        (v) => Array.from(document.querySelectorAll('select')).some((s) => s.value === v),
        id,
      )
    }
    console.log('PASS 12 demos navigation and correct feedback tool for all three')
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(unexpected, [])
  console.log('PASS no app API calls, outside requests or page errors')
} catch (e) {
  console.error('FAIL', point, e.message.slice(0, 360), errors, unexpected.slice(-3))
  console.error(
    (
      await page
        .locator('main')
        .innerText()
        .catch(() => '')
    ).slice(-480),
  )
  await capture('failure').catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
}
