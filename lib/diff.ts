import { engineRoot } from '@/lib/hosting'
import { diffChars, diffLines } from 'diff'
import { ext, MB } from './common'

const maxText = 75000
const checkLength = (v: string) => {
  if (v.length > maxText) throw new Error('文字超过 75,000 字符，请分段对比。')
  if (!v.trim()) throw new Error('没有可提取的文字。扫描件可切到图片对比。')
  return v.replace(/\r\n?/g, '\n')
}
async function fromPDF(buf: ArrayBuffer) {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = engineRoot() + '/pdf.worker.min.mjs'
  const task = pdf.getDocument({
    data: new Uint8Array(buf),
    useWasm: false,
    cMapUrl: engineRoot() + '/cmaps/',
    cMapPacked: true,
    disableFontFace: true,
  })
  try {
    const doc = await task.promise
    if (doc.numPages > 120) throw new Error('请使用 120 页以内的 PDF。')
    const result: string[] = []
    let size = 0
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n),
        text = await page.getTextContent()
      const v = text.items
        .map((part) => ('str' in part ? part.str + (part.hasEOL ? '\n' : '') : ''))
        .join('')
      result.push(v.trim())
      size += v.length
      page.cleanup()
      if (size > maxText) throw new Error('PDF 文字过长，请分段对比。')
    }
    return result.join('\n\n')
  } catch (e) {
    if (e instanceof Error && /^(请|PDF)/.test(e.message)) throw e
    throw new Error('无法读取 PDF，请改用没有密码保护的文本 PDF。')
  } finally {
    await task.destroy()
  }
}
async function fromDocx(buf: ArrayBuffer) {
  const { unzipSync } = await import('fflate')
  let total = 0
  const entries = unzipSync(new Uint8Array(buf), {
    filter: (f) => {
      if (f.name !== 'word/document.xml') return false
      total += f.originalSize
      if (total > 5 * MB) throw new Error('DOCX 正文过大。')
      return true
    },
  })
  const doc = entries['word/document.xml']
  if (!doc || !doc.length || doc.length > 5 * MB) throw new Error('无法读取 DOCX 正文。')
  const xml = new TextDecoder().decode(doc)
  if (/<!DOCTYPE/i.test(xml)) throw new Error('不支持的文档格式。')
  const parsed = new DOMParser().parseFromString(xml, 'application/xml')
  const paras = Array.from(parsed.getElementsByTagNameNS('*', 'p'))
  return paras
    .map((p) =>
      Array.from(p.getElementsByTagNameNS('*', 't'))
        .map((v) => v.textContent)
        .join(''),
    )
    .join('\n')
}
export async function readDocument(file: File) {
  if (file.size > 16 * MB) throw new Error('请选择 16 MB 以内的文档。')
  const type = ext(file.name),
    raw = await file.arrayBuffer()
  if (type === 'pdf') return checkLength(await fromPDF(raw))
  if (type === 'docx') return checkLength(await fromDocx(raw))
  if (
    !['txt', 'md', 'csv', 'json', 'log', 'ts', 'js', 'css', 'py', 'xml', 'html', 'yml', 'tsv'].includes(
      type,
    )
  )
    throw new Error('请选择 PDF、DOCX 或纯文本文件。')
  const text = new TextDecoder().decode(raw)
  if (text.includes('\0')) throw new Error('请使用 UTF-8 文本文件。')
  return checkLength(text)
}
export function compare(a: string, b: string, spaces: boolean) {
  const [old, next] = [a, b].map((v) => (spaces ? v.replace(/\s+/g, '') : v))
  const detailed = diffChars(old, next, { maxEditLength: 2400, timeout: 350 })
  const lines = detailed || diffLines(old, next, { maxEditLength: 1200, timeout: 250 })
  const parts =
    lines && lines.length < 4500
      ? lines
      : [
          { value: old, added: false, removed: true, count: [...old].length },
          { value: next, added: true, removed: false, count: [...next].length },
        ]
  const changes = parts.filter((v) => v.added || v.removed)
  const plus = changes.reduce((n, v) => n + (v.added ? [...v.value].length : 0), 0)
  const minus = changes.reduce((n, v) => n + (v.removed ? [...v.value].length : 0), 0)
  return {
    parts,
    plus,
    minus,
    coarse: !detailed || parts.length !== detailed.length,
    summary: changes.map((v) => (v.added ? '+ ' : '- ') + v.value).join('\n'),
  }
}
export function difference(left: Uint8ClampedArray, right: Uint8ClampedArray, threshold: number) {
  if (left.length !== right.length) throw new Error('画布尺寸不一致。')
  let hits = 0
  const out = new Uint8ClampedArray(left.length)
  for (let i = 0; i < left.length; i += 4) {
    const changed =
      Math.max(
        Math.abs(left[i] - right[i]),
        Math.abs(left[i + 1] - right[i + 1]),
        Math.abs(left[i + 2] - right[i + 2]),
      ) > threshold
    if (changed) {
      hits++
      out[i] = 235
      out[i + 1] = 45
      out[i + 2] = 83
    } else out[i] = out[i + 1] = out[i + 2] = 180 + (left[i] + left[i + 1] + left[i + 2]) * 0.09
    out[i + 3] = 255
  }
  return { out, hits }
}
