export type ListMode = 'auto' | 'line' | 'csv' | 'tab' | 'space'
export type Source = { raw: string; mode: ListMode; column: number; header: boolean }
export type Matches = { foldCase: boolean; foldWidth: boolean }
export const strictMatch: Matches = { foldCase: false, foldWidth: false }
export const maxNames = 5000
export const maxChars = 300000
export function source(raw = '', mode: ListMode = 'auto'): Source {
  return { raw, mode, column: 0, header: false }
}

// Splitting at newlines or commas before looking at quotes would corrupt spreadsheet cells.
function table(raw: string, sep: string) {
  const rows: string[][] = []
  let row: string[] = [],
    value = '',
    inQuotes = false,
    afterQuote = false
  for (let i = 0; i <= raw.length; i++) {
    const char = raw[i]
    if (inQuotes) {
      if (char === undefined) throw new Error('表格中有未闭合的引号，请检查内容或改用每行一项。')
      if (char === '"') {
        if (raw[i + 1] === '"') {
          value += '"'
          i++
        } else {
          inQuotes = false
          afterQuote = true
        }
      } else value += char
    } else if (char === sep || char === '\n' || char === undefined) {
      row.push(value.trim())
      if (row.length > 100) throw new Error('表格超过 100 列。请只粘贴需要的列。')
      value = ''
      afterQuote = false
      if (char !== sep) {
        if (row.some(Boolean)) rows.push(row)
        row = []
        if (rows.length > maxNames + 1) throw new Error('每份名单最多 5000 项。')
      }
    } else if (char === '"' && !value.trim() && !afterQuote) {
      inQuotes = true
      value = ''
    } else if (afterQuote) {
      if (char.trim()) throw new Error('引号之后应当是分隔符。请检查格式或改用每行一项。')
    } else value += char
  }
  return rows
}

export function parseSource(input: Source) {
  try {
    if (input.raw.length > maxChars) throw new Error('内容超过 30 万字，请分批操作。')
    const raw = input.raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    if (raw.includes('\u0000')) throw new Error('文件含有无法读取的字符，请另存为 UTF-8 文本。')
    const format = input.mode === 'auto' && raw.includes('\t') ? 'tab' : input.mode
    const isTable = format === 'csv' || format === 'tab'
    const rows = isTable
      ? table(raw, format === 'csv' ? ',' : '\t')
      : raw
          .split(format === 'space' ? /[\s,，、;；]+/ : format === 'line' ? /\n/ : /[\n,，、;；]+/)
          .map((v) => v.trim())
          .filter(Boolean)
          .map((v) => [v])
    const width = Math.max(
      1,
      rows.reduce((n, r) => Math.max(n, r.length), 0),
    )
    const keys = Array.from({ length: width }, (_, i) =>
      input.header ? (rows[0]?.[i] ?? '').slice(0, 30) : '',
    )
    if (isTable && input.column >= width && rows.length)
      return { values: [], keys, skipped: 0, failure: '选中的列已经不存在，请重新选择。' }
    const entries = rows.slice(input.header ? 1 : 0).map((row) => row[isTable ? input.column : 0] || '')
    const values = entries.filter(Boolean)
    if (values.length > maxNames) throw new Error('每份名单最多 5000 项。')
    if (values.some((s) => s.length > 260 || /[\r\n]/.test(s)))
      throw new Error('单个标识不能换行或超过 260 个字符。请改选姓名或学号列。')
    return { values, keys, skipped: entries.length - values.length, failure: '' }
  } catch (e) {
    return {
      values: [],
      keys: [''],
      skipped: 0,
      failure: e instanceof Error ? e.message : '名单格式无法识别。',
    }
  }
}

export function keyOf(value: string, opt: Matches = strictMatch) {
  const key = opt.foldWidth ? value.normalize('NFKC').trim() : value.trim()
  return opt.foldCase ? key.toLowerCase() : key
}

type Person = { key: string; name: string; count: number }
export function indexNames(names: string[], match: Matches = strictMatch) {
  const list = new Map<string, Person>()
  for (const name of names) {
    const key = keyOf(name, match)
    if (!key) continue
    const entry = list.get(key)
    if (entry) entry.count++
    else list.set(key, { name, key, count: 1 })
  }
  return Array.from(list.values())
}

// Only complete fields bounded by filename separators can match. When multiple
// identifiers occur, leave the row unresolved, even when one is longer.
export function fileCandidates(filename: string, expected: Set<string>, match: Matches) {
  const name = keyOf(filename.split(/[\\/]/).at(-1) || '', match)
  const stem = name.replace(/\.[a-z0-9]{1,12}$/i, '')
  const found = new Set<string>()
  for (const key of [name, stem]) if (expected.has(key)) found.add(key)
  const fields = Array.from(stem.matchAll(/[^\s_.,，、()（）\[\]【】{}+;；\-—]+/gu))
  for (let i = 0; i < fields.length; i++) {
    for (let j = i; j < Math.min(i + 8, fields.length); j++) {
      const key = stem.slice(fields[i].index, fields[j].index! + fields[j][0].length)
      if (expected.has(key)) found.add(key)
    }
  }
  return Array.from(found)
}
export type Resolution = {
  raw: string
  index: number
  candidates: string[]
  key: string | null
  manual: boolean
}
export function reconcile(
  names: string[],
  submitted: string[],
  match: Matches = strictMatch,
  files = false,
  overrides: ReadonlyMap<number, string> = new Map(),
) {
  const people = indexNames(names, match)
  const expected = new Set(people.map((p) => p.key))
  const byKey = new Map(people.map((p) => [p.key, p.name]))
  const counts = new Map<string, number>()
  const outside: string[] = []
  const records: Resolution[] = []
  for (const [index, raw] of submitted.entries()) {
    const direct = keyOf(raw, match)
    const candidates = files
      ? fileCandidates(raw, expected, match)
      : expected.has(direct)
        ? [direct]
        : []
    const picked = overrides.get(index)
    const manual = picked !== undefined && (picked === '' || expected.has(picked))
    const key = manual
      ? picked!
      : candidates.length === 1
        ? candidates[0]
        : candidates.length > 1
          ? null
          : ''
    if (key) counts.set(key, (counts.get(key) || 0) + 1)
    else if (key === '') outside.push(raw)
    records.push({ raw, index, candidates, key, manual })
  }
  const roster = people.map((p) => ({ ...p, received: counts.get(p.key) || 0 }))
  const present = roster.filter((p) => p.received > 0)
  const missing = roster.filter((p) => p.received === 0)
  const repeats = roster.filter((p) => p.received > 1)
  const duplicates = roster.filter((p) => p.count > 1)
  const extra = indexNames(outside, match)
  const uncertain = records.filter((r) => r.key === null)
  const status = (r: Resolution) =>
    r.key === null
      ? '待核对'
      : r.key === ''
        ? '名单外'
        : (counts.get(r.key) || 0) > 1
          ? '重复提交'
          : '已收到'
  const csvRows = () => [
    ['核对结果', '名单标识', '名单次数', '收到次数', '原始提交项', '匹配方式'],
    ...roster.map((r) => [
      r.received === 0 ? '还缺' : r.received > 1 ? '重复提交' : '已收到',
      r.name,
      String(r.count),
      String(r.received),
      '',
      '汇总',
    ]),
    ...records.map((r) => [
      status(r),
      byKey.get(r.key || '') || '',
      '',
      '',
      r.raw,
      r.manual ? '手动' : files ? '文件名' : '文本',
    ]),
  ]
  return {
    roster,
    byKey,
    present,
    missing,
    repeats,
    duplicates,
    extra,
    uncertain,
    records,
    status,
    csvRows,
  }
}

export type TeamPlan = { mode: 'teams' | 'size'; number: number; leaders: string[] }
export function planGroups(names: string[], plan: TeamPlan) {
  const n = names.length
  if (n < 2 || n > maxNames) throw new Error('请提供 2 到 5000 个不同的名字或编号。')
  if (new Set(names).size !== n) throw new Error('名单里有重复项，请先确认如何处理。')
  if (!Number.isSafeInteger(plan.number) || plan.number < 1 || plan.number > maxNames)
    throw new Error('请填写 1 到 5000 之间的整数。')
  const count = plan.mode === 'teams' ? plan.number : Math.ceil(n / plan.number)
  if (count > n) throw new Error('组数不能超过人数。')
  if (count > 200) throw new Error('最多分 200 组，请增加每组人数。')
  const members = new Set(names)
  const unknown = plan.leaders.find((name) => !members.has(name))
  if (unknown !== undefined) throw new Error('名单中找不到「' + unknown + '」。')
  if (new Set(plan.leaders).size !== plan.leaders.length) throw new Error('组长名单中有重复名字。')
  if (plan.leaders.length > count) throw new Error('组长人数超过了组数。')
  return Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0))
}

// Each page stores ranges into the original teams. Only a search needs a list of cell indexes.
export function groupPages(rows: string[][], search = '') {
  const q = search.trim().toLowerCase()
  const width = rows.length > 1 ? 40 : 80
  const pieces: { row: number; offset: number; cells?: number[]; count: number }[] = []
  let hits = 0
  rows.forEach((team, row) => {
    const cells = q ? team.flatMap((name, i) => (name.toLowerCase().includes(q) ? [i] : [])) : undefined
    const length = cells?.length ?? team.length
    hits += length
    for (let offset = 0; offset < length; offset += width) {
      pieces.push({ row, offset, cells, count: Math.min(width, length - offset) })
    }
  })
  pieces.sort((a, b) => a.offset - b.offset || a.row - b.row)
  const pages: (typeof pieces)[] = []
  let page: typeof pieces = []
  let count = 0
  for (const piece of pieces) {
    if (page.length >= 12 || count + piece.count > 80 || page.some((p) => p.row === piece.row)) {
      pages.push(page)
      page = []
      count = 0
    }
    page.push(piece)
    count += piece.count
  }
  if (page.length) pages.push(page)
  return { pages, hits }
}

// Sample without replacement. Reject the short last bucket before reducing modulo n.
export function shuffle(names: string[], random = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const result = names.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const end = Math.floor(4294967296 / (i + 1)) * (i + 1)
    let x = random()
    while (x >= end) x = random()
    const j = x % (i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export function makeGroups(names: string[], plan: TeamPlan) {
  const sizes = planGroups(names, plan)
  const pinned = new Set(plan.leaders)
  const rest = shuffle(names.filter((name) => !pinned.has(name)))
  // Randomize which teams receive the extra person, even with fixed leaders.
  const positions = shuffle(sizes.map((_, i) => String(i)))
  const capacities = sizes.slice()
  positions.forEach((pos, i) => {
    capacities[Number(pos)] = sizes[i]
  })
  let offset = 0
  return capacities.map((size, i) => {
    const leader = plan.leaders[i]
    const count = size - (leader ? 1 : 0)
    const members = rest.slice(offset, offset + count)
    offset += count
    return leader ? [leader, ...members] : members
  })
}
export function drawNames(names: string[], history: string[][], n: number) {
  const past = new Set(history.flat())
  const pool = names.filter((name) => !past.has(name))
  if (!Number.isSafeInteger(n) || n < 1 || n > pool.length) throw new Error('本轮人数不能超过剩余人数。')
  if (new Set(names).size !== names.length) throw new Error('名单里有重复项，请先确认如何处理。')
  return shuffle(pool).slice(0, n)
}
