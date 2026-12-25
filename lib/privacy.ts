export type Word = { text: string; x: number; y: number; w: number; h: number }
export type Box = { x: number; y: number; w: number; h: number; label: string; alias?: string }
export function bounds(
  x: number,
  y: number,
  w: number,
  h: number,
  width: number,
  height: number,
  label: string,
  padding = 0,
): Box {
  const l = Math.max(0, Math.floor(x - padding)),
    t = Math.max(0, Math.floor(y - padding))
  return {
    x: l,
    y: t,
    w: Math.max(0, Math.min(width, Math.ceil(x + w + padding)) - l),
    h: Math.max(0, Math.min(height, Math.ceil(y + h + padding)) - t),
    label,
  }
}
export function detectSensitive(input: Word[], width: number, height: number): Box[] {
  const words = input
    .filter((w) => w.text.trim() && w.w > 0 && w.h > 0)
    .slice(0, 9000)
    .sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)
  const lines: Word[][] = []
  for (const w of words) {
    const last = lines.at(-1)
    if (!last || Math.abs(last[0].y + last[0].h / 2 - w.y - w.h / 2) > Math.max(w.h, last[0].h) * 0.63)
      lines.push([w])
    else last.push(w)
  }
  const out: Box[] = []
  function run(line: Word[]) {
    const map: number[] = []
    let value = ''
    for (const [i, w] of line.entries()) {
      const v = w.text.slice(0, 500).normalize('NFKC').replace(/\s/g, '')
      value += v
      for (let a = 0; a < v.length; a++) map.push(i)
    }
    function cover(l: number, r: number, label: string) {
      const hit = line.slice(map[l], map[r - 1] + 1)
      if (!hit.length) return
      const x = Math.min(...hit.map((v) => v.x)),
        y = Math.min(...hit.map((v) => v.y))
      const w = Math.max(...hit.map((v) => v.x + v.w)) - x,
        h = Math.max(...hit.map((v) => v.y + v.h)) - y
      out.push(bounds(x, y, w, h, width, height, label, Math.max(4, h * 0.22)))
    }
    const rules: [string, RegExp][] = [
      [
        '地址',
        /(?:收货地址|收件地址|地址|住址|发货地|寄件地|详细地址|配送至|收货人|收件人|收件信息|发件人|Address)[:：]?.{1,180}/gi,
      ],
      ['地址', /[\u4e00-\u9fa5]{2,10}[省市区县].{1,35}(?:路|街|巷|号|小区|室|单元|栋).{0,60}/g],
      [
        '昵称或账号',
        /(?:昵称|真实姓名|用户名|姓名|微信号?|联系(?:人|方式)|账号|帐号|支付宝|邮箱|电话|手机(?:号码?)?|[Qq]{2}号?|账号ID|账号名称|user(?:name)?|name|phone|email)[:：=].{1,140}/gi,
      ],
      [
        '单号',
        /(?:快递单号|运单号|订单(?:编号|号)?|物流号|单号|身份证号?|学号|银行卡号?)[:：]?[a-z0-9_-]{3,60}/gi,
      ],
      ['邮箱', /[A-Z0-9._%+-]{1,80}[@＠][A-Z0-9.-]{1,90}[.。][A-Z]{2,20}/gi],
      ['账号', /@[\p{L}\p{N}_-]{2,40}/gu],
      [
        '号码',
        /(?:[+＋]?86[-.]?)?1[3-9](?:[-.]?\d){9}|0\d{2,3}-?\d{7,8}|\d{17}[\dXx]|\d(?:[\d-]{5,38})\d/g,
      ],
    ]
    const used = new Set<number>()
    for (const [label, re] of rules) {
      for (const m of value.matchAll(re)) {
        const start = m.index!,
          end = start + m[0].length
        if (used.has(map[start]) && used.has(map[end - 1])) continue
        cover(start, end, label)
        for (let i = map[start]; i <= map[end - 1]; i++) used.add(i)
      }
    }
  }
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x)
    let runWords: Word[] = []
    for (const word of line) {
      const prev = runWords.at(-1)
      if (prev && (word.x - prev.x - prev.w > Math.max(prev.h, word.h) * 4 || runWords.length >= 200)) {
        run(runWords)
        runWords = []
      }
      runWords.push(word)
    }
    if (runWords.length) run(runWords)
    if (out.length > 200) break
  }
  return out.slice(0, 200)
}
// Find repeated high-contrast vertical bars. These are suggestions, not decoded values.
export function scanBars(rgba: Uint8ClampedArray, width: number, height: number) {
  const groups: { x: number; r: number; y: number; b: number }[] = []
  const stride = Math.max(2, Math.floor(height / 600))
  for (let y = 0; y < height; y += stride) {
    let l = 0,
      prev = 0,
      changes = 0,
      dark = false
    const finish = () => {
      if (changes < 42 || prev - l < 70) return
      const match = groups.find(
        (g) => g.b >= y - stride * 2 && Math.abs(g.x - l) + Math.abs(g.r - prev) < (prev - l) * 0.15,
      )
      if (match) match.b = y
      else if (groups.length < 500) groups.push({ x: l, r: prev, y, b: y })
    }
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const d = rgba[at] + rgba[at + 1] + rgba[at + 2] < 360
      if (d === dark) continue
      if (x - prev > Math.max(16, width / 45)) {
        finish()
        l = x
        changes = 0
      }
      changes++
      prev = x
      dark = d
    }
    finish()
  }
  return groups
    .filter((g) => g.b - g.y > Math.max(14, (g.r - g.x) * 0.07))
    .slice(0, 8)
    .map((g) => bounds(g.x, g.y, g.r - g.x, g.b - g.y, width, height, '疑似条码', 10))
}
