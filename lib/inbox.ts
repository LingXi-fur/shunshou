import type { Note, Screen } from './common'

export const categories = ['遇到问题', '功能建议', '使用感受', '内容举报'] as const
export type PageCursor = { created: number; id: string }
export function filterNotes(rows: Note[], tool: string, category: string, query: string) {
  const q = query.trim().toLocaleLowerCase()
  return rows.filter(
    (n) =>
      (!tool || n.tool === tool) &&
      (!category || n.category === category) &&
      (!q || n.message.toLocaleLowerCase().includes(q) || n.id.toLowerCase().includes(q)),
  )
}
function cell(input: string) {
  // Quote every field and treat formula-like input as text in spreadsheet readers.
  const literal = /^(?:[\s\p{Cf}\u0000-\u001f]*[=+\-@＝＋－＠]|[\t\r\n])/u.test(input)
    ? "'" + input
    : input
  return '"' + literal.replace(/"/g, '""') + '"'
}
export function feedbackCsv(rows: Note[], names: Record<Screen, string>) {
  const entries = rows.map((n) => [
    n.id,
    new Date(n.created).toISOString(),
    names[n.tool],
    n.category,
    n.message,
  ])
  return rowsCsv([['回执编号', '提交时间（UTC）', '工具', '类型', '反馈内容'], ...entries])
}
export function rowsCsv(rows: string[][]) {
  return '\uFEFF' + rows.map((fields) => fields.map(cell).join(',')).join('\r\n') + '\r\n'
}
export function feedbackJson(rows: Note[]) {
  return JSON.stringify(
    rows.map(({ id, tool, category, message, created }) => ({ id, tool, category, message, created })),
    null,
    2,
  )
}
