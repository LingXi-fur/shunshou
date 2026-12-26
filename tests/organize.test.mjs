import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  source,
  parseSource,
  reconcile,
  fileCandidates,
  strictMatch,
  planGroups,
  groupPages,
  makeGroups,
  shuffle,
  drawNames,
} from '../lib/roster.ts'
import {
  money,
  parseCents,
  calculate,
  sampleBook,
  validateBook,
  restore,
  backup,
  addPerson,
  removePerson,
  upsert,
  nextId,
  allocate,
  planPayments,
} from '../lib/bills.ts'
const list = (raw, mode = 'auto', column = 0, header = false) =>
  parseSource({ ...source(raw, mode), column, header })
test('paste names, preserve spaces, identifiers and quoted spreadsheet cells', () => {
  assert.deepEqual(list(' A 001，李雷、Mary Jane\n吴铮 ;B,002').values, [
    'A 001',
    '李雷',
    'Mary Jane',
    '吴铮',
    'B',
    '002',
  ])
  assert.deepEqual(list('A B C', 'space').values, ['A', 'B', 'C'])
  assert.deepEqual(list('甲,乙\n丙 丁', 'line').values, ['甲,乙', '丙 丁'])
  const t = list(
    '\uFEFF编号\t名字\r\n001\t小王\r\n002\t"小""夏"\r\n003\t\r\n004\t"小小,明"',
    'auto',
    1,
    true,
  )
  assert.deepEqual(t.values, ['小王', '小"夏', '小小,明'])
  assert.equal(t.skipped, 1)
  assert.deepEqual(t.keys, ['编号', '名字'])
  assert.deepEqual(
    list('编号,名字,备注\n001,"王,明","他\n说""好"""\n002,李六,', 'csv', 0, true).values,
    ['001', '002'],
  )
  assert.match(list('A,"未结束', 'csv').failure, /引号/)
  assert.match(list('A,"B"x', 'csv').failure, /引号/)
  assert.match(list('A,B', 'csv', 2).failure, /列/)
  assert.match(list('a\n'.repeat(5001)).failure, /5000/)
  assert.match(list('a'.repeat(300001)).failure, /30 万/)
})
test('explicit normalization only, correct submitted + missing counts even with duplicates', () => {
  const input = ['甲', '甲', '小林', '小林子', '００２', 'Ab-1']
  const submissions = ['甲', '小林子', '甲', '002', 'ab-1', '额外', '额外']
  const a = reconcile(input, submissions)
  assert.equal(a.present.length, 2)
  assert.equal(a.repeats.length, 1)
  assert.equal(a.duplicates[0].count, 2)
  assert.equal(a.extra.length, 3)
  assert.equal(a.extra.at(-1).count, 2)
  const b = reconcile(input, submissions, { foldWidth: true, foldCase: true })
  assert.deepEqual(
    b.missing.map((v) => v.name),
    ['小林'],
  )
  assert.equal(b.present.length, 4)
  assert.equal(b.csvRows().length, 1 + b.roster.length + submissions.length)
})
test('conservative filename matching, ambiguous cases, explicit review and unknown names', () => {
  const expected = ['林', '小林', '小林子', 'A-01', '甲一', '乙二']
  const files = [
    '小林子_2026.docx',
    '小林-作业(2).png',
    '05-甲一-乙二.zip',
    '/test/A-01_第一版.pdf',
    '课题小林.doc',
    '没有名字.jpg',
    '小林.png',
  ]
  const a = reconcile(expected, files, strictMatch, true)
  assert.deepEqual(
    a.present.map((v) => v.name),
    ['小林', '小林子', 'A-01'],
  )
  assert.equal(a.uncertain.length, 1)
  assert.equal(a.extra.length, 2)
  assert.equal(a.repeats[0].received, 2)
  assert.deepEqual(fileCandidates('001-001.abc', new Set(['001']), strictMatch), ['001'])
  const b = reconcile(
    expected,
    files,
    strictMatch,
    true,
    new Map([
      [2, '乙二'],
      [5, '不存在'],
    ]),
  )
  assert.equal(b.uncertain.length, 0)
  assert.deepEqual(
    b.missing.map((v) => v.name),
    ['林', '甲一'],
  )
  assert.equal(b.records[2].manual, true)
  assert.equal(b.records[5].manual, false)
  assert.equal(reconcile(expected, files, strictMatch, true, new Map([[2, '']])).extra.length, 3)
})
test('balanced groups cover each member once, max size respected and leaders stay pinned', () => {
  for (const n of [2, 3, 4, 7, 11, 32, 100, 503, 5000]) {
    const names = Array.from({ length: n }, (_, i) => '成员' + i)
    for (const mode of ['teams', 'size']) {
      const number = mode === 'size' ? Math.ceil(n / 4) : Math.min(n, 5)
      const plan = { mode, number, leaders: names.slice(0, 2) }
      const out = makeGroups(names, plan)
      assert.deepEqual(new Set(out.flat()), new Set(names))
      assert.equal(out.flat().length, n)
      assert.equal(out[0][0], names[0])
      assert.equal(out[1][0], names[1])
      const sizes = out.map((r) => r.length)
      assert(Math.max(...sizes) - Math.min(...sizes) <= 1)
      if (mode === 'size') assert(Math.max(...sizes) <= number)
      else assert.equal(out.length, number)
    }
  }
  const plan = { mode: 'teams', number: 2, leaders: [] }
  assert.throws(() => planGroups(['甲', '甲'], plan))
  assert.throws(() => planGroups(['甲', '乙'], { ...plan, number: 3 }))
  assert.throws(() => planGroups(['甲', '乙'], { ...plan, leaders: ['甲', '甲'] }))
  assert.throws(() => planGroups(['甲', '乙'], { ...plan, leaders: ['丙'] }))
})
test('drawing never repeats across rounds, rejection sampling discards out of range', () => {
  const names = ['甲', '乙', '丙', '丁', '戊']
  const first = drawNames(names, [], 3)
  const second = drawNames(names, [first], 2)
  assert.deepEqual(new Set([...first, ...second]), new Set(names))
  assert.throws(() => drawNames(names, [first, second], 1))
  assert.throws(() => drawNames(names, [first], 3))
  assert.throws(() => drawNames(['甲', '甲'], [], 1))
  const stream = [0xffffffff, 2, 0]
  assert.deepEqual(
    shuffle(names.slice(0, 3), () => stream.shift()),
    ['乙', '甲', '丙'],
  )
  assert.equal(stream.length, 0)
})
test('strict integer fen parsing and allocation incl 1-cent remainder, exempt payer and exact amounts', () => {
  for (const [v, n] of [
    ['.5', 50],
    [' １２.０５ ', 1205],
    ['¥1,200.50', 120050],
    ['0.29', 29],
    ['9999999.99', 999999999],
  ])
    assert.equal(parseCents(v), n)
  for (const bad of ['', '0', '-1', 'NaN', '1e3', '12a', '0.002', '1,25', '10000000', 'Infinity', '..1'])
    assert.equal(parseCents(bad), null)
  assert.equal(money(-5), '-0.05')
  const base = { id: 1, payer: 3, parts: [1, 1, 1, 0], memo: '点心', mode: 'equal', cents: 1000 }
  assert.deepEqual(allocate(base), [334, 333, 333, 0])
  assert.deepEqual(allocate({ ...base, id: 2 }), [333, 334, 333, 0])
  assert.deepEqual(allocate({ ...base, mode: 'shares', parts: [50, 100, 150, 0] }), [167, 333, 500, 0])
  assert.deepEqual(allocate({ ...base, mode: 'fixed', parts: [100, 100, 800, 0] }), [100, 100, 800, 0])
  const book = { ...sampleBook(), entries: [base] }
  assert.equal(calculate(book).people[3].balance, 1000)
  assert.throws(() => validateBook({ ...book, entries: [{ ...base, mode: 'fixed' }] }))
  assert.throws(() => validateBook({ ...book, entries: [{ ...base, parts: [0, 0, 0, 0] }] }))
})
test('a partial payment reduces the balance without increasing expenses, undoable via record removal', () => {
  const book = sampleBook(),
    first = calculate(book)
  assert.equal(first.total, 32250)
  assert.equal(first.people[0].owed, 6900)
  const p = first.payments[0]
  const e = {
    id: nextId(book),
    memo: '先转一部分',
    mode: 'transfer',
    payer: p.from,
    recipient: p.to,
    cents: 1000,
  }
  const partial = upsert(book, e)
  const r = calculate(partial)
  assert.equal(first.total, r.total)
  assert.equal(r.people[p.from].balance, first.people[p.from].balance + 1000)
  assert.equal(r.people[p.to].balance, first.people[p.to].balance - 1000)
  assert.equal(calculate(upsert(partial, { ...e, cents: 500 })).people[p.from].sent, 500)
  assert.throws(() => upsert(book, { ...e, recipient: p.from }))
  assert.deepEqual(planPayments([50, -30, -50, 30]), [
    { from: 2, to: 0, cents: 50 },
    { from: 1, to: 3, cents: 30 },
  ])
})
test('book backups validate input and preserve old splits when participants change', () => {
  const book = sampleBook()
  const extra = addPerson(book, '小新')
  assert.deepEqual(restore(backup(book)), book)
  assert.deepEqual(calculate(extra).people.slice(0, 4), calculate(book).people)
  assert.equal(calculate(extra).people[4].balance, 0)
  assert.deepEqual(removePerson(extra, 4), book)
  assert.throws(() => removePerson(book, 1))
  assert.throws(() => addPerson(book, ' 小林 '))
  assert.throws(() => restore('{invalid'))
  assert.throws(() => restore(JSON.stringify(book)))
  assert.throws(() => validateBook({ ...book, entries: [book.entries[1], book.entries[1]] }))
  for (const evil of [
    { parts: [1, 1] },
    { payer: 88 },
    { cents: 0.01 },
    { mode: '???' },
    { id: -1 },
    { cents: 1e16 },
    { parts: [1, 0, 1, -1] },
  ]) {
    assert.throws(() =>
      restore(
        JSON.stringify({
          format: 'shunshou-bill-v1',
          book: { ...book, entries: [{ ...book.entries[0], ...evil }] },
        }),
      ),
    )
  }
})
test('randomized bills always settle exactly without negative payments or losing a cent', () => {
  let seed = 1702
  const pick = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  for (let round = 1; round <= 200; round++) {
    const len = 2 + pick(39),
      names = Array.from({ length: len }, (_, i) => '成员' + i)
    const entries = Array.from({ length: 1 + pick(19) }, (_, i) => ({
      mode: 'shares',
      memo: '拼单',
      id: i + 1,
      parts: names.map((_, j) => (j % 3 ? 1 + pick(100000) : 0)),
      payer: pick(len),
      cents: 1 + pick(999999999),
    }))
    const book = { title: '测试', names, entries }
    const { payments, people, total, details } = calculate(book)
    assert.equal(
      people.reduce((a, p) => a + p.owed, 0),
      total,
    )
    assert.equal(
      people.reduce((a, p) => a + p.paid, 0),
      total,
    )
    assert(payments.length <= len - 1)
    for (const { item, shares } of details)
      assert.equal(
        shares.reduce((a, n) => a + n, 0),
        item.cents,
      )
    const balances = people.map((p) => p.balance)
    for (const { from, to, cents } of payments) {
      assert(cents > 0 && from !== to && Number.isSafeInteger(cents))
      balances[from] += cents
      balances[to] -= cents
    }
    assert(balances.every((n) => n === 0))
  }
})

test('CSV text fields cannot become commands in spreadsheet programs', async () => {
  const { rowsCsv } = await import('../lib/inbox.ts')
  const trap = '=2+2'
  const report = reconcile(['001', trap], [trap, '+1', '@example', '-1', '００１'])
  const file = rowsCsv(report.csvRows())
  assert.ok(file.includes('"001"'))
  for (const key of [trap, '+1', '@example', '-1']) assert.ok(file.includes('"\'' + key + '"'))
  const book = sampleBook()
  book.title = '@费用'
  book.entries[0].memo = '=2+3'
  const costs = rowsCsv(calculate(book).csv)
  assert.ok(costs.includes('"\'@费用"'))
  assert.ok(costs.includes('"\'=2+3"'))
})
test('totals stay in integer range at the input limits, and settled transfers never double count', () => {
  const names = Array.from({ length: 40 }, (_, i) => '成员' + i)
  const entries = Array.from({ length: 300 }, (_, i) => ({
    id: i + 1,
    payer: 0,
    memo: '出行',
    mode: 'shares',
    parts: names.map((_, j) => 100000 - j),
    cents: 999999999,
  }))
  const book = { title: '上限检查', names, entries }
  const { total, people, payments } = calculate(book)
  assert.equal(total, 299999999700)
  assert.equal(
    people.reduce((a, p) => a + p.owed, 0),
    total,
  )
  assert.equal(payments.length, 39)
  assert.throws(() =>
    upsert(book, { id: 301, mode: 'transfer', payer: 1, recipient: 0, cents: 1, memo: 'test' }),
  )
  const example = sampleBook()
  const first = calculate(example)
  for (const { from, to, cents } of first.payments)
    example.entries.push({
      id: nextId(example),
      mode: 'transfer',
      payer: from,
      recipient: to,
      cents,
      memo: '已转',
    })
  const end = calculate(example)
  assert.equal(end.total, first.total)
  assert.equal(end.payments.length, 0)
  assert(end.people.every((p) => p.balance === 0))
})
test('explicitly resolving to an outsider keeps both raw records and removes ambiguous status', () => {
  const out = reconcile(
    ['A01', 'A02'],
    ['A01_A02.csv', 'A01_A02.csv'],
    strictMatch,
    true,
    new Map([
      [0, 'A02'],
      [1, ''],
    ]),
  )
  assert.equal(out.records.length, 2)
  assert.equal(out.present.length, 1)
  assert.equal(out.extra.length, 1)
  assert.equal(out.uncertain.length, 0)
  assert.deepEqual(
    out.missing.map((r) => r.name),
    ['A01'],
  )
})

test('large teams render at most 80 names and searches preserve original positions', () => {
  for (const groups of [1, 2, 7, 12, 25, 79, 200]) {
    const rows = Array.from({ length: groups }, (_, i) =>
      Array.from(
        { length: Math.floor(5000 / groups) + (i < 5000 % groups ? 1 : 0) },
        (_, j) => 'A-' + i + '-' + j,
      ),
    )
    for (const q of ['', '-1-', 'a-0-11', 'absent']) {
      const { pages, hits } = groupPages(rows, q)
      const seen = []
      for (const page of pages) {
        assert(page.length <= 12)
        assert(page.reduce((a, p) => a + p.count, 0) <= 80)
        assert.equal(new Set(page.map((p) => p.row)).size, page.length)
        for (const p of page) {
          for (let index = p.offset; index < p.offset + p.count; index++)
            seen.push(rows[p.row][p.cells?.[index] ?? index])
        }
      }
      const expected = rows.flat().filter((name) => name.toLowerCase().includes(q))
      assert.equal(hits, expected.length)
      assert.deepEqual(seen.sort(), expected.sort())
    }
  }
})
