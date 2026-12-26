import assert from 'node:assert/strict'
import test from 'node:test'
import { filterNotes, feedbackCsv, feedbackJson } from '../lib/inbox.ts'
import { titleOf } from '../lib/common.ts'
const rows = [
  { id: 'ab001', tool: 'mask', message: 'PDF, "文档"\n第二行', category: '功能建议', created: 12345678 },
  { id: 'cd002', tool: 'pick', message: '手机看不到按钮', category: '遇到问题', created: 23456789 },
]
test('inbox filters combine across tools, category, message, receipt and blank input', () => {
  assert.deepEqual(filterNotes(rows, 'mask', '功能建议', '  pdf '), [rows[0]])
  assert.deepEqual(filterNotes(rows, '', '', 'CD00'), [rows[1]])
  assert.deepEqual(filterNotes(rows, 'pick', '功能建议', ''), [])
  assert.deepEqual(filterNotes(rows, '', '', '  '), rows)
})
test('CSV quotes Chinese text, commas, newlines and double quotes', () => {
  const csv = feedbackCsv(rows, titleOf)
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes('"截图打码","功能建议","PDF, ""文档""\n第二行"\r\n'))
  assert.ok(csv.includes('"帮我选","遇到问题","手机看不到按钮"'))
})
test('CSV treats spreadsheet formula prefixes as text while JSON preserves original notes', () => {
  for (const message of ['=1+2', '+SUM(4)', '\t=7', '-1+2', '  @tag', '\n  =1+9', '\u200b=5', '＝1+2']) {
    const row = { ...rows[1], message }
    assert.ok(feedbackCsv([row], titleOf).includes('"' + "'" + message + '"'))
    assert.deepEqual(JSON.parse(feedbackJson([{ ...row, extra: 'excluded' }])), [row])
  }
})
