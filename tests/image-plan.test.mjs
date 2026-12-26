import { checkImageHeader } from '../lib/image-header.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  arrange,
  joinDefault,
  compressDefault,
  paperDefault,
  rotated,
  cropRect,
  compressionLink,
  compressionFrom,
  distinctName,
  paperLayout,
  problem,
  targetSize,
  maxOutput,
} from '../lib/image-plan.ts'
import { findOverlap } from '../lib/overlap.ts'
import { photoPdf } from '../lib/image-pdf.ts'

test('preflight rejects huge PNG and JPEG dimensions, animated WebP and mislabeled text', () => {
  const png = Buffer.alloc(40)
  png.write('89504e470d0a1a0a', 'hex')
  png.writeUInt32BE(13, 8)
  png.write('IHDR', 12)
  png.writeUInt32BE(10000, 16)
  png.writeUInt32BE(8000, 20)
  assert.throws(() => checkImageHeader(png), /5500/)
  const jpg = Buffer.from([255, 216, 255, 224, 0, 3, 1, 255, 194, 0, 8, 8, 0x20, 0x00, 0x20, 0x00, 0])
  assert.throws(() => checkImageHeader(jpg), /5500/)
  const web = Buffer.alloc(30)
  web.write('RIFF')
  web.write('WEBPVP8X', 8)
  web[20] = 2
  assert.throws(() => checkImageHeader(web), /动图/)
  assert.throws(() => checkImageHeader(Buffer.from('abc')), /请检查/)
})
const base = { width: 1200, height: 1800, turn: 0, start: 0, end: 0 }
test('compression presets are isolated from filenames, query data and room tokens', () => {
  const c = { ...compressDefault, kb: 102, width: 348, height: 510, policy: 'pad', format: 'png' }
  const u = new URL(compressionLink('https://example.org/collect?from=private#secret', c))
  assert.equal(u.pathname, '/compress')
  assert.doesNotMatch(u.href, /secret|private|collect/)
  assert.deepEqual(compressionFrom(u.search), c)
  assert.equal(
    compressionLink('https://example.org/repo/?id=42#compress', compressDefault),
    'https://example.org/repo/?kb=200&format=jpg&edge=2560#compress',
  )
  assert.deepEqual(
    compressionFrom('?kb=-3&w=99999&h=nan&edge=2&format=exe&fit=stretch'),
    compressDefault,
  )
})
test('rejects ambiguous dimensions and handles duplicate names even on case insensitive disks', () => {
  const check = (patch) =>
    problem('compress', { ...compressDefault, ...patch }, joinDefault, paperDefault)
  for (const kb of [0, -2, NaN, Infinity, 0.9, 25001]) assert.ok(check({ kb }))
  assert.ok(check({ width: 4000, height: 4000, policy: 'pad' }))
  assert.deepEqual(targetSize(base, compressDefault), { width: 1200, height: 1800 })
  assert.deepEqual(targetSize(base, { ...compressDefault, policy: 'pad' }), { width: 480, height: 640 })
  const used = new Set()
  assert.deepEqual(
    ['图A.png', '图a.PNG', '图a.webp'].map((n) => distinctName(n, 'jpg', used)),
    ['图A-处理后.jpg', '图a-处理后-2.jpg', '图a-处理后-3.jpg'],
  )
})
test('joins respect orientation, cuts, order, rounding, gap and browser pixel budget', () => {
  const edited = { ...base, turn: 1, start: 90, end: 30 }
  assert.deepEqual(rotated(edited), { width: 1800, height: 1200 })
  assert.deepEqual(cropRect(edited, true), { x: 90, y: 0, width: 1680, height: 1200 })
  const vertical = arrange([base, edited], { ...joinDefault, edge: 300, gap: 6 })
  assert.deepEqual(vertical.panels[1].dest, { x: 0, y: 456, width: 300, height: 180 })
  assert.equal(vertical.height, 636)
  const row = arrange([base, edited], { ...joinDefault, horizontal: true, edge: 300, gap: 6 })
  assert.deepEqual(row.panels[1].dest, { x: 206, y: 0, width: 420, height: 300 })
  for (const horizontal of [false, true])
    for (let n = 1; n <= 24; n++) {
      const photos = Array.from({ length: n }, (_, i) => ({
        ...base,
        turn: i % 4,
        width: 860 + ((37 * i) % 500),
        start: i * 2,
      }))
      const layout = arrange(photos, { ...joinDefault, edge: 4096, horizontal, gap: 33 })
      assert.ok(layout.width * layout.height <= maxOutput)
      assert.ok(Math.max(layout.width, layout.height) <= 14500)
      const total =
        layout.panels.reduce((a, p) => a + (horizontal ? p.dest.width : p.dest.height), 0) +
        layout.gap * (n - 1)
      assert.equal(total, horizontal ? layout.width : layout.height)
    }
  assert.throws(() => arrange([{ ...base, width: 1, height: 10000 }], joinDefault), /过长/)
})
test('seam detector suggests a distinctive overlap and abstains for flat or repeated content', () => {
  const pattern = (x, y) => (Math.sin(x * 43.79 + y * 72.3) * 127 + 128) | 0
  const part = (start, fn = pattern) => ({
    width: 96,
    height: 160,
    pixels: Uint8ClampedArray.from({ length: 96 * 160 }, (_, i) =>
      fn(i % 96, start + Math.floor(i / 96)),
    ),
  })
  const repeated = (x, y) => pattern(x, y % 12)
  assert.equal(findOverlap(part(0), part(120))?.rows, 40)
  assert.equal(
    findOverlap(
      part(0, () => 222),
      part(120, () => 222),
    ),
    null,
  )
  assert.equal(findOverlap(part(0, repeated), part(120, repeated)), null)
})
test('full-height seam search detects a deep, non-divisible pixel overlap', () => {
  const part = (offset) => ({
    width: 96,
    height: 1900,
    pixels: Uint8ClampedArray.from({ length: 96 * 1900 }, (_, i) => {
      const row = offset + Math.floor(i / 96)
      return 32 + ((row * 113 + (row % 91) ** 2 + (i % 96) * row * 13) % 198)
    }),
  })
  assert.equal(findOverlap(part(0), part(1173))?.rows, 727)
})
test('periodic four-row sampling cannot turn a 160 pixel seam into 159', () => {
  const strip = (offset) => ({
    width: 96,
    height: 640,
    pixels: Uint8ClampedArray.from({ length: 96 * 640 }, (_, i) => {
      const row = Math.floor(i / 384) + offset,
        col = i % 96
      const k = (((row + 17) * 22861 + (col + 139) * 28559) ^ (row * col * 29)) >>> 0
      return (k % 241) * 0.299 + ((k >> 3) % 231) * 0.587 + ((k >> 7) % 211) * 0.114
    }),
  })
  assert.equal(findOverlap(strip(0), strip(120))?.rows, 160)
})
test('A4 auto orientation, aspect ratio, margins and PDF object offsets', async () => {
  const images = [base, rotated({ ...base, turn: 1 })].map((size, i) => {
    const { page, dest } = paperLayout(size, paperDefault)
    assert.equal(page.width > page.height, i === 1)
    assert.ok(dest.x > 28 && dest.y > 28)
    assert.ok(Math.abs(dest.width / dest.height - size.width / size.height) < 1e-8)
    return {
      ...size,
      page,
      dest,
      blob: new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }),
    }
  })
  assert.throws(() => photoPdf([]))
  const output = photoPdf(images)
  const text = Buffer.from(await output.arrayBuffer()).toString('latin1')
  const offset = Number(text.match(/startxref\n(\d+)\n/)[1])
  assert.equal(text.slice(offset, offset + 4), 'xref')
  assert.match(text, /\/Count 2 /)
  const index = text.slice(offset).split('\n')
  assert.equal(index[1], '0 9')
  for (let id = 1; id < 9; id++)
    assert.ok(text.slice(Number(index[id + 2].slice(0, 10))).startsWith(id + ' 0 obj\n'))
})
