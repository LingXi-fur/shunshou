import { encode, surface } from './image-engine'

// Three small illustrations rendered on demand, with no remote assets.
export async function postcards(signal: AbortSignal) {
  const samples: File[] = []
  for (const [i, [title, sky, glow, sun, far, mid, near]] of [
    ['海风来信', '#85d7e1', '#ffedd2', '#ffe38a', '#71b4bb', '#328da3', '#20537b'],
    ['山间漫步', '#ffc89e', '#ffdfbb', '#fff7ca', '#ea9983', '#bc636b', '#653c61'],
    ['夜航日记', '#665eaa', '#dfadcd', '#ffecab', '#8883cb', '#575ba2', '#253462'],
  ].entries()) {
    if (signal.aborted) break
    const w = i === 1 ? 760 : 1080,
      h = i === 1 ? 1040 : 720
    const g = surface(w, h)
    try {
      const grad = g.createLinearGradient(0, 0, 0, h * 0.83)
      grad.addColorStop(0, sky)
      grad.addColorStop(1, glow)
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      g.fillStyle = sun
      g.beginPath()
      g.arc(w * (i === 1 ? 0.32 : 0.74), h * 0.37, 98, 0, Math.PI * 2)
      g.fill()
      if (i === 2) {
        for (let j = 0; j < 36; j++) {
          g.beginPath()
          g.arc((203 * j + 48) % w, (79 * j + 50) % (h * 0.5), 2 + (j % 3), 0, Math.PI * 2)
          g.fill()
        }
      } else {
        g.strokeStyle = near
        g.lineWidth = 5
        for (let j = 0; j < 3; j++) {
          g.save()
          g.translate(w * (i === 1 ? 0.74 : 0.32) + 50 * j, h * 0.29 - Math.sin(j) * 46)
          g.rotate(-0.1 - j * 0.14)
          g.beginPath()
          g.moveTo(-26, -8)
          g.quadraticCurveTo(-10, -11, 0, 3)
          g.quadraticCurveTo(10, -11, 26, -8)
          g.stroke()
          g.restore()
        }
      }
      for (const [j, color] of [far, mid, near].entries()) {
        const y = h * (0.5 + j * 0.14)
        g.fillStyle = color
        g.beginPath()
        g.moveTo(0, h)
        for (let x = 0; x <= w; x += 2) {
          const phase = (x / w) * (4 + j) + j * 7 + i * 2
          const wave =
            i === 1
              ? 130 * Math.abs(Math.sin(phase * 1.4))
              : 58 * Math.sin(phase) + 35 * Math.sin(phase * 2.6)
          g.lineTo(x, y - wave)
        }
        g.lineTo(w, h)
        g.fill()
      }
      g.fillStyle = 'white'
      g.font = 'bold 56px system-ui'
      g.fillText(title, 52, h - 78)
      g.globalAlpha = 0.8
      g.font = 'bold 20px system-ui'
      g.fillText('0' + (i + 1) + '    /    SHUNSHOU     •     POSTCARDS', 55, h - 36)
      samples.push(new File([await encode(g.canvas, 'png')], title + '.png', { type: 'image/png' }))
    } finally {
      g.canvas.width = 0
    }
  }
  return samples
}
