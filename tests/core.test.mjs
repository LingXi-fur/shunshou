import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ranking, pairs, recommendations, calendar, shuffled } from '../lib/results.ts'
import { safeName, ext, CAP } from '../lib/common.ts'
import { bounds, detectSensitive, scanBars } from '../lib/privacy.ts'

test('votes and ties carry the correct option through random display order', () => {
  assert.deepEqual(
    shuffled([1, 2, 3], () => 0),
    [2, 3, 1],
  )
  assert.deepEqual(ranking(3, [{ choice: 1 }, { choice: 1 }, { choice: 2 }]), [
    { i: 1, score: 2 },
    { i: 2, score: 1 },
    { i: 0, score: 0 },
  ])
})
test('duels cover unordered pairs exactly once and ties are preserved', () => {
  assert.equal(new Set(pairs(6).map((v) => v.join(','))).size, 15)
  assert.deepEqual(
    ranking(3, [{ order: [1, 0, 2] }]).map((v) => v.score),
    [1, 1, 1],
  )
})
test('required attendee overrides a higher vote count', () => {
  const res = recommendations(
    [1, 2, 3],
    [{ grades: [0, 1, 2], must: true }, { grades: [2, 2, 0] }, { grades: [2, 0, 0] }],
  )
  assert.deepEqual(
    res.map((v) => v.time),
    [2, 3, 1],
  )
  assert.deepEqual(
    res.map((v) => v.blocked),
    [0, 0, 1],
  )
})
test('iCalendar uses UTC across midnight, escapes punctuation and folds UTF-8', () => {
  const result = calendar(
    Date.UTC(2027, 0, 1, 23, 30),
    90,
    '你好,见面;地点\n里的长标题'.repeat(4),
    'demo',
  )
  assert.match(result, /DTEND:20270102T010000Z/)
  assert.match(result, /你好\\,见面\\;地点\\n/)
  assert.ok(result.split('\r\n').every((s) => Buffer.byteLength(s) <= 75))
})
test('safe basenames, lookalike control characters and extension handling', () => {
  const s = safeName(' ../../fake\u202efdp/../../../day\\年级.PDF')
  assert.ok(!s.includes('/') && !s.includes('\\') && !s.startsWith('.'))
  assert.equal(ext(s), 'pdf')
  assert.equal(ext('abc'), '')
  assert.ok(!CAP.test('https://example.com'))
})
function line(txt, y = 0, shift = 2) {
  return [...txt].map((text, i) => ({ text, x: shift + i * 10, y, w: 9, h: 15 }))
}
for (const [id, value] of [
  ['手机号', '138 0013 8000'],
  ['邮件', 'demo@example.invalid'],
  ['快递单', '快递单号：SF23456789101'],
  ['地址', '收货地址：示例路一号'],
  ['账号', '用户名称 @demo_user'],
  ['身份证', '11010120000101001X'],
  ['昵称', '昵称：虚拟角色'],
]) {
  test('OCR handles split tokens / ' + id, () => {
    const result = detectSensitive(line(value), 720, 600)
    assert.ok(result.length > 0)
    assert.ok(result.every((b) => b.x >= 0 && b.y >= 0 && b.w + b.x <= 720 && b.h + b.y <= 600))
  })
}
test('OCR ignores unrelated labels and incomplete numbers on separate rows', () => {
  assert.deepEqual(detectSensitive([...line('你好 1234'), ...line('今天 5678', 36)], 400, 200), [])
  assert.deepEqual(bounds(5, 5, 200, 100, 180, 100, 'left', 12), {
    x: 0,
    y: 0,
    w: 180,
    h: 100,
    label: 'left',
  })
})
test('bar candidates require both a band of lines and enough transitions', () => {
  const b = new Uint8ClampedArray(240 * 85 * 4).fill(255)
  for (let y = 15; y <= 65; y++)
    for (let x = 22; x < 211; x += 4) b.fill(0, (y * 240 + x) * 4, (y * 240 + x + 2) * 4)
  assert.ok(scanBars(b, 240, 85).length)
  b.fill(255)
  assert.equal(scanBars(b, 240, 85).length, 0)
})
