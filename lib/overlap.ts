export type Strip = { width: number; height: number; pixels: Uint8ClampedArray }
export type Seam = { rows: number; error: number }

// The fast pass distributes samples across the whole overlap. Vary their
// positions within each band so a regular line spacing cannot hide a seam.
function measure(a: Strip, b: Strip, rows: number, full: boolean) {
  const width = a.width,
    span = rows - 4
  const count = full ? span : Math.min(span, 80)
  let error = 0,
    detail = 0,
    sampled = 0
  for (let k = 0; k < count; k++) {
    const y = 2 + (count === span ? k : Math.floor(((k + ((k * 43) % 79) / 79) * span) / count))
    const top = (a.height - rows + y) * width
    for (let x = 3 + (full ? 0 : k % 3); x < width - 3; x += full ? 1 : 3) {
      const av = a.pixels[top + x]
      error += Math.abs(av - b.pixels[y * width + x])
      if (full) detail += Math.min(48, Math.abs(av - a.pixels[top + width + x]))
      sampled++
    }
  }
  return { rows, error: error / sampled, detail: detail / sampled }
}

// Always recheck the best matches at every sampled pixel. Refuse flat or
// repeated regions, ambiguous ties and mismatched images.
export function findOverlap(a: Strip, b: Strip): Seam | null {
  if (a.width !== b.width || a.width < 16) return null
  const height = Math.min(a.height, b.height)
  const min = Math.max(12, Math.ceil(height * 0.07))
  const max = Math.min(4800, Math.floor(height * 0.88))
  if (max <= min) return null
  const ranked: Seam[] = []
  for (let rows = min; rows <= max; rows++) ranked.push(measure(a, b, rows, false))
  ranked.sort((left, right) => left.error - right.error)
  if (!ranked.length || ranked[0].error > 10) return null
  const candidates = ranked.slice(0, 12)
  const distinct = ranked.find((v) => Math.abs(v.rows - ranked[0].rows) > 3)
  if (distinct && !candidates.includes(distinct)) candidates.push(distinct)
  const precise = candidates
    .map((match) => measure(a, b, match.rows, true))
    .sort((x, y) => x.error - y.error)
  const best = precise[0]
  if (best.error > 8 || best.detail <= 2.1) return null
  if (precise[1] && precise[1].error <= best.error + 0.05) return null
  const rival = precise.find((c) => Math.abs(c.rows - best.rows) > 3)
  if (!rival || rival.error < best.error * 1.35 + 1.75) return null
  return { rows: best.rows, error: best.error }
}
