export function pairs(n: number) {
  const result: [number, number][] = []
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) result.push([a, b])
  return result
}
export function shuffled<T>(input: T[], random = Math.random) {
  const list = [...input]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
export function ranking(n: number, entries: { order?: number[]; choice?: number }[]) {
  const a = Array.from({ length: n }, (_, i) => ({ i, score: 0 }))
  for (const e of entries)
    for (const i of e.order ?? [e.choice]) if (i !== undefined && a[i]) a[i].score++
  return a.sort((x, y) => y.score - x.score || x.i - y.i)
}
export function recommendations(times: number[], people: { grades?: number[]; must?: boolean }[]) {
  return times
    .map((time, i) => {
      let yes = 0,
        maybe = 0,
        blocked = 0
      for (const p of people) {
        const grade = p.grades?.[i]
        if (grade === 2) yes++
        else if (grade === 1) maybe++
        else if (p.must) blocked++
      }
      return { time, i, yes, maybe, blocked, no: people.length - yes - maybe, score: 2 * yes + maybe }
    })
    .sort((a, b) => a.blocked - b.blocked || b.score - a.score || b.yes - a.yes || a.time - b.time)
}
export function calendar(start: number, minutes: number, title: string, roomId: string) {
  const date = (v: number) => new Date(v).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const escape = (s: string) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/[,;]/g, (c) => '\\' + c)
  const fold = (s: string) => {
    let cur = '',
      line = ''
    for (const ch of s) {
      if (new TextEncoder().encode(line + ch).length > 72) {
        cur += line + '\r\n'
        line = ' '
      }
      line += ch
    }
    return cur + line
  }
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Shunshou//TimeTogether//ZH',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + roomId + '-' + start + '@shunshou',
    'DTSTAMP:' + date(Date.now()),
    'DTSTART:' + date(start),
    'DTEND:' + date(start + minutes * 60000),
    'SUMMARY:' + escape(title),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}
