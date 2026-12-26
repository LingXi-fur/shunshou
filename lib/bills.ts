export const maxPeople = 40
export const maxEntries = 300
export const expenseModes = ['equal', 'shares', 'fixed'] as const
export type Division = (typeof expenseModes)[number]
type Common = { id: number; cents: number; memo: string; payer: number }
export type Expense = Common & { mode: Division; parts: number[] }
export type Transfer = Common & { mode: 'transfer'; recipient: number }
export type Entry = Expense | Transfer
export type Book = { title: string; names: string[]; entries: Entry[] }
export type Payment = { from: number; to: number; cents: number }
export const modeLabel = { equal: '均分', shares: '按份数', fixed: '指定金额', transfer: '已转账' }
export function money(cents: number) {
  return (
    (cents < 0 ? '-' : '') +
    Math.floor(Math.abs(cents) / 100) +
    '.' +
    String(Math.abs(cents) % 100).padStart(2, '0')
  )
}
export function parseCents(raw: string, allowZero = false) {
  const text = raw.normalize('NFKC').trim().replace(/^¥\s*/, '')
  if (!/^(?:(?:\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null
  const [units, frac = ''] = text.replaceAll(',', '').split('.')
  const amount = Number(units) * 100 + Number(frac.padEnd(2, '0'))
  return amount <= 999999999 && (allowZero || amount > 0) ? amount : null
}

function must(check: unknown, message: string): asserts check {
  if (!check) throw new Error(message)
}
function validInt(n: unknown, low: number, high: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= low && n <= high
}
function plain(v: unknown, max: number) {
  must(
    typeof v === 'string' &&
      v.trim().length > 0 &&
      v.trim().length <= max &&
      !/[\u0000-\u001f\u007f]/.test(v),
    '名称不能为空、过长或含换行。',
  )
  return v.trim()
}
export function checkNames(names: unknown) {
  must(Array.isArray(names) && names.length >= 2 && names.length <= maxPeople, '需要 2 到 40 位成员。')
  const list = names.map((n) => plain(n, 24))
  must(
    new Set(list.map((v) => v.normalize('NFKC').toLowerCase())).size === list.length,
    '成员有重名，请加上编号或昵称区分。',
  )
  return list
}
function data(v: unknown): Record<string, unknown> {
  must(v && typeof v === 'object' && !Array.isArray(v), '账本内容不完整。')
  return v as Record<string, unknown>
}
function entry(raw: unknown, n: number): Entry {
  const { id, mode, memo, cents, payer, parts, recipient } = data(raw)
  must(validInt(id, 1, 1e9), '记录编号无效。')
  must(validInt(cents, 1, 999999999), '每笔请填 0.01 至 9999999.99 元，最多两位小数。')
  must(validInt(payer, 0, n - 1), '请选择实际付款人。')
  const base = { id, memo: plain(memo, 48), payer, cents }
  if (mode === 'transfer') {
    must(validInt(recipient, 0, n - 1) && recipient !== payer, '请选择不同的转出人和收款人。')
    return { ...base, mode, recipient }
  }
  must(mode === 'equal' || mode === 'shares' || mode === 'fixed', '无法识别分摊方式。')
  const limit = mode === 'equal' ? 1 : mode === 'shares' ? 100000 : 999999999
  must(
    Array.isArray(parts) && parts.length === n && parts.every((v) => validInt(v, 0, limit)),
    '请检查每个人的分摊数值。',
  )
  const total = parts.reduce((a, b) => a + b, 0)
  must(total > 0, '请至少选择一个分摊人。')
  if (mode === 'fixed') must(total === cents, '分摊金额合计 ' + money(total) + ' 元，与本笔金额不符。')
  return { ...base, mode, parts: [...parts] }
}

// All amounts are integer fen. Share weights are hundredths, capped at 1000 per
// person so even the largest allowed amount times a weight is exactly representable.
export function allocate(item: Expense) {
  if (item.mode === 'fixed') return item.parts.slice()
  const total = item.parts.reduce((a, b) => a + b, 0)
  const shares = item.parts.map((n) => Math.floor((item.cents * n) / total))
  const left = item.cents - shares.reduce((a, b) => a + b, 0)
  const eligible = item.parts.flatMap((weight, i) =>
    weight ? [{ i, r: (item.cents * weight) % total }] : [],
  )
  const start = (item.id - 1) % eligible.length
  const ranked = eligible.map((v, j) => ({
    ...v,
    order: (j - start + eligible.length) % eligible.length,
  }))
  ranked.sort((a, b) => b.r - a.r || a.order - b.order)
  for (const { i } of ranked.slice(0, left)) shares[i]++
  return shares
}
export function validateBook(input: unknown): Book {
  const { title, names, entries } = data(input)
  const checked = checkNames(names)
  must(Array.isArray(entries) && entries.length <= maxEntries, '账本最多 300 笔记录。')
  const clean = entries.map((r) => entry(r, checked.length))
  must(new Set(clean.map((r) => r.id)).size === clean.length, '账本有重复的记录编号。')
  return { title: plain(title, 36), names: checked, entries: clean }
}
export function backup(book: Book) {
  return JSON.stringify({ format: 'shunshou-bill-v1', book: validateBook(book) }, null, 2)
}
export function restore(text: string): Book {
  let input
  try {
    input = data(JSON.parse(text.replace(/^\uFEFF/, '')))
  } catch {
    throw new Error('无法读取账本，请选择从顺手铺保存的 JSON 文件。')
  }
  must(input.format === 'shunshou-bill-v1', '不支持这个账本格式。')
  return validateBook(input.book)
}
export function nextId(book: Book) {
  const used = new Set(book.entries.map((e) => e.id))
  let id = Math.max(0, ...used) + 1
  if (id > 1e9) {
    id = 1
    while (used.has(id)) id++
  }
  return id
}
export function upsert(book: Book, item: Entry) {
  const exists = book.entries.some((e) => e.id === item.id)
  return validateBook({
    ...book,
    entries: exists ? book.entries.map((e) => (e.id === item.id ? item : e)) : [...book.entries, item],
  })
}
export function addPerson(book: Book, name: string) {
  return validateBook({
    ...book,
    names: [...book.names, name],
    entries: book.entries.map((e) => (e.mode === 'transfer' ? e : { ...e, parts: [...e.parts, 0] })),
  })
}
export function removePerson(book: Book, index: number) {
  must(validInt(index, 0, book.names.length - 1), '成员不存在。')
  const shift = (n: number) => (n > index ? n - 1 : n)
  const entries = book.entries.map((e) => {
    must(
      e.payer !== index && (e.mode === 'transfer' ? e.recipient !== index : !e.parts[index]),
      '此成员已有记录，请先修改相关账目。',
    )
    return e.mode === 'transfer'
      ? { ...e, payer: shift(e.payer), recipient: shift(e.recipient) }
      : { ...e, payer: shift(e.payer), parts: e.parts.filter((_, i) => i !== index) }
  })
  return validateBook({ ...book, names: book.names.filter((_, i) => i !== index), entries })
}

export function planPayments(balances: number[]): Payment[] {
  must(
    balances.every(Number.isSafeInteger) && balances.reduce((a, b) => a + b, 0) === 0,
    '账目不平，请检查记录。',
  )
  const get = (sign: number) => balances.flatMap((v, i) => (v * sign > 0 ? [{ i, left: sign * v }] : []))
  const payers = get(-1),
    receivers = get(1)
  const order = (a: { left: number; i: number }, b: { left: number; i: number }) =>
    b.left - a.left || a.i - b.i
  const out: Payment[] = []
  while (payers.length) {
    payers.sort(order)
    receivers.sort(order)
    const sender = payers[0]
    const receive = receivers.find((p) => p.left === sender.left) || receivers[0]
    const cents = Math.min(sender.left, receive.left)
    out.push({ from: sender.i, to: receive.i, cents })
    sender.left -= cents
    receive.left -= cents
    if (!sender.left) payers.shift()
    if (!receive.left) receivers.splice(receivers.indexOf(receive), 1)
  }
  return out
}
export function calculate(input: Book) {
  const book = validateBook(input)
  const people = book.names.map((name, index) => ({
    name,
    index,
    paid: 0,
    owed: 0,
    sent: 0,
    received: 0,
    balance: 0,
  }))
  let total = 0,
    expenses = 0
  const details = book.entries.map((e) => {
    if (e.mode === 'transfer') {
      people[e.payer].sent += e.cents
      people[e.recipient].received += e.cents
      return { item: e, shares: [] }
    }
    const shares = allocate(e)
    total += e.cents
    expenses++
    people[e.payer].paid += e.cents
    shares.forEach((v, i) => {
      people[i].owed += v
    })
    return { item: e, shares }
  })
  for (const p of people) p.balance = p.paid - p.owed + p.sent - p.received
  const payments = planPayments(people.map((p) => p.balance))
  const instructions = payments.map(
    (p) => book.names[p.from] + ' 付给 ' + book.names[p.to] + ' ¥' + money(p.cents),
  )
  const summary = [
    book.title + ' · 合计 ¥' + money(total),
    ...people.map(
      (p) =>
        p.name +
        '　垫付 ' +
        money(p.paid) +
        '，应摊 ' +
        money(p.owed) +
        (p.sent ? '，已转出 ' + money(p.sent) : '') +
        (p.received ? '，已收到 ' + money(p.received) : ''),
    ),
    '',
    ...(instructions.length ? ['待转账', ...instructions] : ['已结清']),
  ].join('\n')
  // Build rows only for explicit exports. Large ledgers have up to 12,000 individual amounts.
  return {
    people,
    details,
    total,
    expenses,
    payments,
    summary,
    get csv() {
      return [
        ['账本', book.title, '总支出（元）', money(total)],
        ['成员', '已垫付', '应分摊', '已转出', '已收回', '还应付', '还应收'],
        ...people.map((p) => [
          p.name,
          ...[p.paid, p.owed, p.sent, p.received, Math.max(-p.balance, 0), Math.max(p.balance, 0)].map(
            money,
          ),
        ]),
        [],
        [
          '记录',
          '类别',
          '项目',
          '金额（元）',
          '付款人',
          '收款人',
          ...book.names.map((name) => name + ' 应摊'),
        ],
        ...details.map(({ item: e, shares }) => [
          String(e.id),
          modeLabel[e.mode],
          e.memo,
          money(e.cents),
          book.names[e.payer],
          e.mode === 'transfer' ? book.names[e.recipient] : '',
          ...shares.map(money),
        ]),
        [],
        ['待转出', '待收款', '建议转账金额（元）'],
        ...payments.map((p) => [book.names[p.from], book.names[p.to], money(p.cents)]),
      ]
    },
  }
}
export function sampleBook(): Book {
  return {
    title: '周末出游',
    names: ['小林', '阿禾', '小夏', '可可'],
    entries: [
      { id: 1, mode: 'equal', memo: '午餐', cents: 23600, payer: 0, parts: [1, 1, 1, 1] },
      { id: 2, mode: 'equal', memo: '返程打车', cents: 4650, payer: 1, parts: [0, 1, 1, 1] },
      { id: 3, mode: 'shares', memo: '饮料', cents: 4000, payer: 2, parts: [100, 200, 0, 100] },
    ],
  }
}
