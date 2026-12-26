export type Strip = { width: number; height: number; pixels: Uint8ClampedArray }
export type Seam = { rows: number; error: number }
// Compare a strip at the bottom of the first capture to one at the top of the next.
// Reject pairs with little detail, ambiguous repeated patterns or insufficient overlap.
export function findOverlap(a: Strip, b: Strip): Seam | null {
  if (a.width !== b.width) return null
  const height = Math.min(a.height, b.height),
    width = a.width
  const min = Math.max(12, Math.ceil(height * 0.07))
  const max = Math.min(620, Math.floor(height * 0.88))
  if (max <= min || width < 16) return null
  const ranked: Seam[] = []
  for (let overlap = min; overlap <= max; overlap++) {
    let error = 0,
      detail = 0,
      sampled = 0
    const dy = Math.max(1, Math.floor(overlap / 56))
    for (let y = 2; y < overlap - 2; y += dy) {
      const aRow = (a.height - overlap + y) * width
      for (let x = 3; x < width - 3; x += 3) {
        const av = a.pixels[aRow + x],
          bv = b.pixels[y * width + x]
        error += Math.abs(av - bv)
        detail += Math.min(48, Math.abs(av - a.pixels[aRow + width + x]))
        sampled++
      }
    }
    if (sampled && detail / sampled > 2.1) ranked.push({ rows: overlap, error: error / sampled })
  }
  ranked.sort((left, right) => left.error - right.error)
  const best = ranked[0]
  if (!best || best.error > 8) return null
  const rival = ranked.find((c) => Math.abs(c.rows - best.rows) > 3)
  if (!rival || rival.error < best.error * 1.35 + 1.75) return null
  return best
}
