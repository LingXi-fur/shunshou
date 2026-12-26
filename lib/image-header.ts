const tooBig = '单张图片不能超过 5500 万像素。'
const motion = '目前只支持静态图片，请先将动图导出为单帧。'
export function checkDimensions(w: number, h: number) {
  if (!w || !h) throw new Error('无法读取图片尺寸。')
  if (w * h > 55000000) throw new Error(tooBig)
}
// A cheap size check before decoding common large images. The browser is
// still responsible for parsing the file, including unusual JPEG metadata.
export function checkImageHeader(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const signature = (i: number, n: number) => String.fromCharCode(...bytes.subarray(i, i + n))
  const n = bytes.length
  if (n >= 24 && signature(0, 8) === '\u0089PNG\r\n\u001a\n' && signature(12, 4) === 'IHDR') {
    checkDimensions(dv.getUint32(16), dv.getUint32(20))
    for (let i = 8; i + 12 <= n;) {
      const kind = signature(i + 4, 4)
      if (kind === 'acTL') throw new Error(motion)
      if (kind === 'IDAT') break
      i += dv.getUint32(i) + 12
    }
    return
  }
  if (n >= 30 && signature(0, 4) === 'RIFF' && signature(8, 4) === 'WEBP') {
    const tag = signature(12, 4)
    if (tag === 'VP8X') {
      if (bytes[20] & 2) throw new Error(motion)
      const u24 = (i: number) => bytes[i] + bytes[i + 1] * 256 + bytes[i + 2] * 65536
      checkDimensions(1 + u24(24), 1 + u24(27))
    } else if (tag === 'VP8L') {
      const bits = dv.getUint32(21, true)
      checkDimensions(1 + (bits & 16383), 1 + ((bits >>> 14) & 16383))
    } else if (tag === 'VP8 ') {
      checkDimensions(dv.getUint16(26, true) & 16383, dv.getUint16(28, true) & 16383)
    }
    return
  }
  if (n >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    for (let i = 2; i < n;) {
      if (bytes[i++] !== 255) break
      while (i < n && bytes[i] === 255) i++
      const marker = bytes[i++]
      if (i + 2 > n || marker === 217 || marker === 218) break
      if (marker === 1 || (marker >= 208 && marker <= 215)) continue
      const size = dv.getUint16(i)
      if (size < 2) break
      if (
        marker >= 192 &&
        marker <= 207 &&
        ![196, 200, 204].includes(marker) &&
        size >= 7 &&
        i + 7 <= n
      ) {
        checkDimensions(dv.getUint16(i + 5), dv.getUint16(i + 3))
        break
      }
      i += size
    }
    return
  }
  throw new Error('支持 JPG、PNG、WebP，请检查文件或先转换格式。')
}
