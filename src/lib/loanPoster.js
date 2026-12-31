/** Draws the shareable 3:4 picture of the loan tower. No salary or rent figures ever go on it. */
import { WINDOWS, litCount } from '../components/LoanTower.jsx'

const FONT = '"Inter Variable", Inter, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'

export function drawPoster({ schedule, years, title, amount, lines, legend, site }) {
  const c = document.createElement('canvas')
  c.width = 1080; c.height = 1440
  const g = c.getContext('2d')
  const sky = g.createLinearGradient(0, 0, 0, 1440)
  sky.addColorStop(0, '#0b1526'); sky.addColorStop(1, '#22385c')
  g.fillStyle = sky; g.fillRect(0, 0, 1080, 1440)

  const text = (s, x, y, size, color, weight = 500, max) => {
    g.font = `${weight} ${size}px ${FONT}`
    g.fillStyle = color
    g.fillText(s, x, y, max)
  }
  text(title, 72, 130, 44, '#dbe5f5')
  text(amount, 66, 284, 152, '#ffffff', 650, 940)

  // Tower
  const fh = 25, tw = 440, tx = 568, ground = 1330
  const top = ground - 44 - years * fh
  g.fillStyle = '#33486b'
  g.fillRect(tx + 44, top - 16, tw - 88, 16)
  g.fillRect(tx + tw / 2 - 2, top - 52, 4, 36)
  const ww = (tw - 32) / WINDOWS
  for (let k = 0; k < years; k++) {
    const y = ground - 44 - (k + 1) * fh
    const r = schedule.rows[k]
    if (!r) {
      g.strokeStyle = '#5fd3a6'; g.lineWidth = 2; g.setLineDash([9, 7])
      g.strokeRect(tx + 2, y + 2, tw - 4, fh - 4)
      g.setLineDash([])
      continue
    }
    g.fillStyle = '#1f3150'; g.fillRect(tx, y, tw, fh + 1)
    const lit = litCount(r.share)
    for (let w = 0; w < WINDOWS; w++) {
      g.fillStyle = w < lit ? '#ffd166' : '#5a7199'
      g.fillRect(tx + 16 + w * ww + 4, y + 5, ww - 8, fh - 10)
    }
  }
  g.fillStyle = '#33486b'; g.fillRect(tx - 14, ground - 44, tw + 28, 44)
  g.fillStyle = '#ffd98a'; g.fillRect(tx + tw / 2 - 40, ground - 32, 80, 32)
  g.fillStyle = '#0b1526'; g.fillRect(0, ground, 1080, 110)

  // Facts, left column
  let y = 420
  for (const [label, value, color] of lines) {
    text(label, 72, y, 32, '#b7c6de', 500, 460)
    text(value, 72, y + 58, 52, color || '#ffffff', 620, 460)
    y += 148
  }
  y = 1170
  for (const [color, label] of legend) {
    g.fillStyle = color; g.fillRect(72, y - 24, 26, 26)
    text(label, 114, y, 28, '#dbe5f5', 500, 420)
    y += 50
  }
  text(site, 72, ground + 66, 32, '#ffffff', 600, 936)
  return c
}

/** Phone: share sheet with the picture. Elsewhere: download it. Returns 'shared' | 'saved' | 'cancelled'. */
export async function sharePoster(canvas, { text, url }) {
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'))
  if (!blob) throw new Error('no image')
  const file = new File([blob], 'loan-tower.png', { type: 'image/png' })
  const touch = window.matchMedia?.('(pointer: coarse)').matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${text}\n${url}` }); return 'shared' } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  return 'saved'
}
