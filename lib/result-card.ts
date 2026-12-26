export type CardRow = { label: string; text: string; amount?: string }
export type ResultCard = {
  kind: '分组结果' | '抽签结果' | 'AA 分账' | '缺交提醒'
  heading: string
  subtitle: string
  rows: CardRow[]
}
type Piece = { label: string; lines: string[]; amount?: string; height: number }
const font =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft Yahei", "Noto Sans CJK SC", sans-serif'
const palette = {
  分组结果: ['#166953', '#dcf5e8', '#f0f8f3'],
  抽签结果: ['#6844ae', '#eee5ff', '#f6f3fe'],
  'AA 分账': ['#283fa7', '#dfe8ff', '#f2f6ff'],
  缺交提醒: ['#8d5109', '#fcebc6', '#fff8ec'],
}
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  const breakpoints =
    typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null
  const parts = breakpoints ? Array.from(breakpoints.segment(text), (g) => g.segment) : Array.from(text)
  let current = ''
  for (const c of parts) {
    if (c === '\n' || (current && ctx.measureText(current + c).width > width)) {
      lines.push(current)
      current = c === '\n' ? '' : c.trimStart()
    } else current += c
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}
// Plan all page boundaries up front, but draw one page at a time. No silent name truncation.
export function prepareCard(card: ResultCard) {
  if (card.rows.length > 700 || card.rows.reduce((s, r) => s + r.text.length, 0) > 16000)
    throw new Error('结果较长，请导出 CSV，或分批生成图片。')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法绘图，请改用复制或 CSV。')
  const [accent, tint, bg] = palette[card.kind]
  const bold = (size: number) => '700 ' + size + 'px ' + font
  const normal = (size: number) => '500 ' + size + 'px ' + font
  ctx.font = bold(55)
  const titles = wrap(ctx, card.heading, 854)
  const header = 230 + titles.length * 69
  const pages: Piece[][] = [[]]
  let used = 0
  for (const r of card.rows) {
    ctx.font = bold(35)
    const range = r.amount ? Math.max(305, 810 - ctx.measureText(r.amount).width - 48) : 812
    const lines = wrap(ctx, r.text, range)
    for (let i = 0; i < lines.length; i += 8) {
      const part = lines.slice(i, i + 8)
      const piece = {
        label: r.label + (i ? ' · 续' : ''),
        amount: i ? undefined : r.amount,
        lines: part,
        height: 88 + part.length * 50,
      }
      if (used + piece.height > 1510 - header) {
        pages.push([])
        used = 0
      }
      pages.at(-1)!.push(piece)
      used += piece.height + 16
    }
  }
  if (pages.length > 36) throw new Error('结果超过 36 页，请导出 CSV 或分批操作。')
  function render(index: number) {
    const pieces = pages[index]
    const sheet = document.createElement('canvas')
    sheet.width = 1000
    sheet.height = header + pieces.reduce((s, row) => s + row.height + 16, 0) + 112
    const p = sheet.getContext('2d')!
    const rect = (x: number, y: number, w: number, h: number, r: number, color: string) => {
      p.fillStyle = color
      p.beginPath()
      if (typeof p.roundRect === 'function') p.roundRect(x, y, w, h, r)
      else p.rect(x, y, w, h)
      p.fill()
    }
    const write = (
      v: string,
      x: number,
      y: number,
      style: string,
      color: string,
      align: 'left' | 'right' = 'left',
      max = 860,
    ) => {
      p.font = style
      p.fillStyle = color
      p.textAlign = align
      p.textBaseline = 'middle'
      p.fillText(v, x, y, max)
    }
    const ink = '#162c4a'
    rect(0, 0, sheet.width, sheet.height, 0, bg)
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) rect(698 + i * 32, 54 + j * 32, 6, 6, 3, tint)
    rect(65, 52, 190, 56, 28, accent)
    write(card.kind, 88, 82, bold(29), 'white', 'left', 151)
    write('顺手铺', 933, 82, bold(32), accent, 'right')
    titles.forEach((s, i) => write(s, 64, 169 + i * 69, bold(55), ink))
    write(card.subtitle, 65, header - 56, normal(30), accent)
    let y = header
    for (const part of pieces) {
      rect(62, y, 876, part.height, 24, '#ffffff')
      rect(93, y + 29, 8, 25, 4, accent)
      write(part.label, 117, y + 43, normal(25), accent, 'left', 760)
      for (const [i, s] of part.lines.entries())
        write(s, 94, y + 98 + i * 50, bold(35), ink, 'left', 812)
      if (part.amount) write(part.amount, 906, y + 98, bold(35), accent, 'right', 466)
      y += part.height + 16
    }
    rect(64, y + 14, 870, 2, 0, tint)
    write('顺手铺   /   ' + card.kind, 65, y + 61, normal(25), accent)
    write(index + 1 + ' / ' + pages.length, 932, y + 61, bold(25), accent, 'right')
    return new Promise<Blob>((resolve, reject) =>
      sheet.toBlob((blob) => {
        sheet.width = sheet.height = 1
        if (blob) resolve(blob)
        else reject(new Error('图片生成失败，请使用 CSV。'))
      }, 'image/png'),
    )
  }
  return { pages: pages.length, render }
}
