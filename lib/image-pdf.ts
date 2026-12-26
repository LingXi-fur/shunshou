import type { Box, Rect } from './image-plan'
export type PdfImage = Box & { blob: Blob; page: Box; dest: Rect }
const num = (a: number) => Number(a.toFixed(4)).toString()

// JPEG streams come only from the page's own canvas encoder. No source names,
// EXIF fields, URLs, scripts or other external content enter the PDF.
export function photoPdf(images: PdfImage[]): Blob {
  if (!images.length) throw new Error('没有可导出的页面。')
  const chunks: BlobPart[] = []
  let size = 0
  const offsets: number[] = []
  function append(part: string | Blob) {
    if (typeof part === 'string') {
      const bytes = new TextEncoder().encode(part)
      chunks.push(bytes)
      size += bytes.byteLength
    } else {
      chunks.push(part)
      size += part.size
    }
  }
  function object(id: number, ...parts: (string | Blob)[]) {
    offsets[id] = size
    append(id + ' 0 obj\n')
    parts.forEach(append)
    append('\nendobj\n')
  }
  append('%PDF-1.4\n')
  append(new Blob([new Uint8Array([37, 226, 227, 207, 211, 10])]))
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(
    2,
    '<< /Type /Pages /Count ' +
      images.length +
      ' /Kids [' +
      images.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
      '] >>',
  )
  images.forEach(({ blob, width, height, page, dest }, i) => {
    if (blob.type !== 'image/jpeg' || !blob.size) throw new Error('PDF 页面解码失败。')
    const id = 3 + i * 3
    const draw =
      'q\n' +
      [dest.width, 0, 0, dest.height, dest.x, page.height - dest.y - dest.height].map(num).join(' ') +
      ' cm\n/Photo Do\nQ\n'
    object(
      id,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        num(page.width) +
        ' ' +
        num(page.height) +
        '] /Resources << /XObject << /Photo ' +
        (id + 2) +
        ' 0 R >> >> /Contents ' +
        (id + 1) +
        ' 0 R >>',
    )
    object(id + 1, '<< /Length ' + draw.length + ' >>\nstream\n' + draw + 'endstream')
    object(
      id + 2,
      '<< /Type /XObject /Subtype /Image /Width ' +
        width +
        ' /Height ' +
        height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        blob.size +
        ' >>\nstream\n',
      blob,
      '\nendstream',
    )
  })
  const xref = size
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (let i = 1; i < offsets.length; i++) append(String(offsets[i]).padStart(10, '0') + ' 00000 n \n')
  append('trailer\n<< /Root 1 0 R /Size ' + offsets.length + ' >>\nstartxref\n' + xref + '\n%%EOF\n')
  return new Blob(chunks, { type: 'application/pdf' })
}
