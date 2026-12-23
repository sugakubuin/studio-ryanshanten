import { JOKER } from '../core/types.ts'
import jc from '../assets/courts/jc.svg?url'
import jd from '../assets/courts/jd.svg?url'
import jh from '../assets/courts/jh.svg?url'
import js from '../assets/courts/js.svg?url'
import qc from '../assets/courts/qc.svg?url'
import qd from '../assets/courts/qd.svg?url'
import qh from '../assets/courts/qh.svg?url'
import qs from '../assets/courts/qs.svg?url'
import kc from '../assets/courts/kc.svg?url'
import kd from '../assets/courts/kd.svg?url'
import kh from '../assets/courts/kh.svg?url'
import ks from '../assets/courts/ks.svg?url'
import jokerArt from '../assets/courts/joker.svg?url'

const SUIT_COL = ['#18181b', '#c42630', '#1c5cc2', '#1d8441']
const SUIT_JP = ['スペード', 'ハート', 'ダイヤ', 'クラブ']
const NUMF = '"Barlow Condensed","Arial Narrow",sans-serif'

export function rankLabel(r: number) {
  return r === 14 || r === 1 ? 'A' : r === 13 ? 'K' : r === 12 ? 'Q' : r === 11 ? 'J' : String(r)
}

export function cardName(c: number) {
  if (c === JOKER) return 'ジョーカー'
  return SUIT_JP[c & 3] + 'の' + rankLabel((c >> 2) + 2)
}

export const fontsReady: Promise<void> =
  typeof document !== 'undefined' && document.fonts
    ? Promise.race([
        document.fonts.load('700 40px "Barlow Condensed"').then(() => undefined),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 1500)
        }),
      ]).catch(() => undefined)
    : Promise.resolve()

function star(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, fill: string, stroke?: string) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? R * 0.42 : R
    const px = x + q * Math.cos(a)
    const py = y + q * Math.sin(a)
    if (i) ctx.lineTo(px, py)
    else ctx.moveTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.lineWidth = 0.9
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function hexA(h: string, a: number) {
  const n = parseInt(h.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}

function drawSuit(ctx: CanvasRenderingContext2D, s: number, x: number, y: number, size: number, flip: boolean) {
  ctx.save()
  ctx.translate(x, y)
  if (flip) ctx.rotate(Math.PI)
  ctx.scale(size, size)
  ctx.fillStyle = SUIT_COL[s]!
  if (s === 3) {
    for (const [cx, cy, r] of [
      [0, -0.25, 0.215],
      [-0.25, 0.07, 0.215],
      [0.25, 0.07, 0.215],
      [0, 0.02, 0.13],
    ] as const) {
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(0.045, 0.08)
    ctx.quadraticCurveTo(0.08, 0.4, 0.2, 0.5)
    ctx.lineTo(-0.2, 0.5)
    ctx.quadraticCurveTo(-0.08, 0.4, -0.045, 0.08)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.beginPath()
    if (s === 1) {
      ctx.moveTo(0, 0.45)
      ctx.bezierCurveTo(-0.12, 0.3, -0.5, 0.06, -0.5, -0.16)
      ctx.bezierCurveTo(-0.5, -0.42, -0.16, -0.52, 0, -0.26)
      ctx.bezierCurveTo(0.16, -0.52, 0.5, -0.42, 0.5, -0.16)
      ctx.bezierCurveTo(0.5, 0.06, 0.12, 0.3, 0, 0.45)
    } else if (s === 2) {
      ctx.moveTo(0, -0.5)
      ctx.quadraticCurveTo(0.16, -0.2, 0.38, 0)
      ctx.quadraticCurveTo(0.16, 0.2, 0, 0.5)
      ctx.quadraticCurveTo(-0.16, 0.2, -0.38, 0)
      ctx.quadraticCurveTo(-0.16, -0.2, 0, -0.5)
    } else {
      ctx.moveTo(0, -0.5)
      ctx.bezierCurveTo(0.12, -0.3, 0.5, -0.1, 0.5, 0.12)
      ctx.bezierCurveTo(0.5, 0.34, 0.2, 0.4, 0.04, 0.22)
      ctx.quadraticCurveTo(0.08, 0.4, 0.2, 0.5)
      ctx.lineTo(-0.2, 0.5)
      ctx.quadraticCurveTo(-0.08, 0.4, -0.04, 0.22)
      ctx.bezierCurveTo(-0.2, 0.4, -0.5, 0.34, -0.5, 0.12)
      ctx.bezierCurveTo(-0.5, -0.1, -0.12, -0.3, 0, -0.5)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

const PIPS: Record<number, number[][]> = (() => {
  const L = 30
  const Mx = 50
  const R = 70
  const T = 27
  const B = 113
  const C = 70
  const f4 = [27, 55.7, 84.3, 113]
  return {
    2: [
      [Mx, T],
      [Mx, B],
    ],
    3: [
      [Mx, T],
      [Mx, C],
      [Mx, B],
    ],
    4: [
      [L, T],
      [R, T],
      [L, B],
      [R, B],
    ],
    5: [
      [L, T],
      [R, T],
      [Mx, C],
      [L, B],
      [R, B],
    ],
    6: [
      [L, T],
      [R, T],
      [L, C],
      [R, C],
      [L, B],
      [R, B],
    ],
    7: [
      [L, T],
      [R, T],
      [Mx, 48.5],
      [L, C],
      [R, C],
      [L, B],
      [R, B],
    ],
    8: [
      [L, T],
      [R, T],
      [Mx, 48.5],
      [L, C],
      [R, C],
      [Mx, 91.5],
      [L, B],
      [R, B],
    ],
    9: [...f4.map((y) => [L, y]), ...f4.map((y) => [R, y]), [Mx, C]],
    10: [...f4.map((y) => [L, y]), ...f4.map((y) => [R, y]), [Mx, 41.3], [Mx, 98.7]],
  }
})()

function drawJoker(ctx: CanvasRenderingContext2D, w: number, h: number, indices = true) {
  const ink = '#7a4f0e'
  ctx.save()
  ctx.scale(w / 100, h / 140)
  rr(ctx, 0.6, 0.6, 98.8, 138.8, 6.5)
  ctx.fillStyle = '#fbf8f0'
  ctx.fill()
  ctx.lineWidth = 0.8
  ctx.strokeStyle = 'rgba(40,30,20,.28)'
  ctx.stroke()
  const corner = () => {
    ctx.fillStyle = ink
    ctx.font = '700 10.5px ' + NUMF
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    'JOKER'.split('').forEach((ch, i) => ctx.fillText(ch, 9.5, 14 + i * 9.6))
    star(ctx, 9.5, 63, 4.4, ink)
  }
  if (indices) {
    corner()
    ctx.save()
    ctx.translate(100, 140)
    ctx.rotate(Math.PI)
    corner()
    ctx.restore()
  }
  ctx.save()
  rr(ctx, 21, 13, 58, 114, 3)
  ctx.fillStyle = 'rgba(214,167,79,.14)'
  ctx.fill()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = ink
  ctx.stroke()
  ctx.clip()
  ctx.beginPath()
  ctx.arc(50, 62, 25, 0, Math.PI * 2)
  ctx.lineWidth = 0.7
  ctx.strokeStyle = 'rgba(122,79,14,.45)'
  ctx.stroke()
  star(ctx, 50, 62, 20, '#d6a74f', ink)
  ctx.fillStyle = ink
  ctx.font = '700 16px ' + NUMF
  ctx.textAlign = 'center'
  ctx.fillText('JOKER', 50, 106)
  ctx.restore()
  ctx.restore()
}

const COURT: Record<number, string> = {
  36: js!, 37: jh!, 38: jd!, 39: jc!,
  40: qs!, 41: qh!, 42: qd!, 43: qc!,
  44: ks!, 45: kh!, 46: kd!, 47: kc!,
}

const courtImg = new Map<string, HTMLImageElement>()
let artReadyResolve: () => void = () => {}
export const artReady: Promise<void> =
  typeof Image === 'undefined'
    ? Promise.resolve()
    : new Promise((resolve) => {
        artReadyResolve = resolve
      })

function paintCourt(ctx: CanvasRenderingContext2D, img: HTMLImageElement, suit: number, w: number, h: number, joker: boolean) {
  const m = ctx.getTransform()
  const scaleX = Math.hypot(m.a, m.b) || 1
  const scaleY = Math.hypot(m.c, m.d) || 1
  const tmp = document.createElement('canvas')
  tmp.width = Math.max(1, Math.round(w * scaleX))
  tmp.height = Math.max(1, Math.round(h * scaleY))
  const t = tmp.getContext('2d', { willReadFrequently: true })!
  t.imageSmoothingEnabled = true
  t.imageSmoothingQuality = 'high'
  t.drawImage(img, 0, 0, tmp.width, tmp.height)
  const image = t.getImageData(0, 0, tmp.width, tmp.height)
  const d = image.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!
    const g = d[i + 1]!
    const b = d[i + 2]!
    const a = d[i + 3]!
    if (a < 20) continue
    if (joker && r > 110 && r > g + 25 && r > b + 25) {
      const tone = r / 255
      d[i] = tone > 0.72 ? 0xd6 : 0x7a
      d[i + 1] = tone > 0.72 ? 0xa7 : 0x4f
      d[i + 2] = tone > 0.72 ? 0x4f : 0x0e
    } else if (suit === 2 && r > 130 && r > g * 1.45 && r > b * 1.45) {
      const tone = Math.min(1, Math.max(0, (r - 80) / 160))
      d[i] = Math.round(0x0c + (0x1c - 0x0c) * tone)
      d[i + 1] = Math.round(0x2c + (0x5c - 0x2c) * tone)
      d[i + 2] = Math.round(0x64 + (0xc2 - 0x64) * tone)
    } else if (suit === 3 && r < 78 && g < 78 && b < 78 && Math.abs(r - g) < 20 && Math.abs(g - b) < 20) {
      const tone = 1 - r / 78
      d[i] = Math.round(0x1d + (0xb7 - 0x1d) * (1 - tone) * 0.15)
      d[i + 1] = Math.round(0x84 * (0.45 + 0.55 * (1 - tone)))
      d[i + 2] = Math.round(0x41 * (0.45 + 0.55 * (1 - tone)))
    }
  }
  t.putImageData(image, 0, 0)
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(tmp, 0, 0, w, h)
  ctx.restore()
}

const urlCache = new Map<number | 'b', string>()

function loadCourts() {
  const urls = [...Object.values(COURT), jokerArt!]
  let left = urls.length
  const done = () => {
    left -= 1
    if (left <= 0) {
      urlCache.clear()
      artReadyResolve()
    }
  }
  for (const url of urls) {
    const img = new Image()
    img.onload = () => {
      courtImg.set(url, img)
      done()
    }
    img.onerror = done
    img.src = url
  }
}

if (typeof Image !== 'undefined') loadCourts()

function coverIndex(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#fbf8f0'
  ctx.fillRect(1.5, 1.5, 30, 40)
  ctx.save()
  ctx.translate(100, 140)
  ctx.rotate(Math.PI)
  ctx.fillRect(1.5, 1.5, 30, 40)
  ctx.restore()
}

const COURT_VB_W = 167.0869141
const COURT_VB_H = 242.6669922

/** 元画像の隅インデックス（文字・小さなスート）の viewBox 座標。絵柄側の大きなスートは含めない。 */
const COURT_INDEX: Record<number, Array<[number, number, number, number]>> = {
  36: [[3.6, -1, 16, 36], [2.1, 31, 18.2, 21.9]],
  37: [[4.3, -0.1, 16, 36], [2.4, 32.4, 17.8, 18.7]],
  38: [[3.4, -1.2, 16, 36], [2.1, 31, 18.1, 23.7]],
  39: [[3.7, -2.4, 16, 36], [1.7, 30, 19, 19]],
  40: [[0.4, -1.7, 22.4, 32], [2.1, 27, 18.2, 21.9]],
  41: [[0.2, -1.1, 22.3, 32], [2.4, 28.1, 17.8, 18.7]],
  42: [[0.2, -1.2, 22.4, 32], [2.1, 28.4, 18.1, 23.7]],
  43: [[0.5, -1.2, 22.3, 32], [1.7, 28, 19, 19]],
  44: [[1.2, 1, 20, 32], [2.1, 29, 18.2, 21.9]],
  45: [[0.9, 0, 20, 32], [2.4, 29.1, 17.8, 18.7]],
  46: [[0.6, 0.6, 21, 33], [2.1, 28.4, 18.1, 23.7]],
  47: [[0.5, -0.9, 21, 35], [1.7, 30, 19, 19]],
}

function blankOriginalIndex(ctx: CanvasRenderingContext2D, card: number) {
  const boxes = COURT_INDEX[card]
  if (!boxes) return
  const sx = 100 / COURT_VB_W
  const sy = 140 / COURT_VB_H
  ctx.save()
  rr(ctx, 0.6, 0.6, 98.8, 138.8, 6.5)
  ctx.clip()
  ctx.fillStyle = '#ffffff'
  const paint = () => {
    for (const [x, y, w, h] of boxes) {
      const pad = 0.7
      let px = x - pad
      let py = y - pad
      let pw = w + pad * 2
      let ph = h + pad * 2
      if (px < 1.4) {
        pw -= 1.4 - px
        px = 1.4
      }
      if (py < 1.4) {
        ph -= 1.4 - py
        py = 1.4
      }
      if (px + pw > 23.6) pw = 23.6 - px
      ctx.fillRect(px * sx, py * sy, pw * sx, ph * sy)
    }
  }
  paint()
  ctx.translate(100, 140)
  ctx.rotate(Math.PI)
  paint()
  ctx.restore()
}

export function drawFace(
  ctx: CanvasRenderingContext2D,
  c: number,
  w: number,
  h: number,
  indices = true,
  hideArtIndex = false,
) {
  if (c === JOKER) {
    const img = courtImg.get(jokerArt!)
    if (!img) {
      drawJoker(ctx, w, h, indices)
      return
    }
    ctx.save()
    ctx.scale(w / 100, h / 140)
    paintCourt(ctx, img, 0, 100, 140, true)
    if (indices) {
      ctx.fillStyle = '#fbf8f0'
      ctx.fillRect(1.2, 1.2, 24, 74)
      ctx.save()
      ctx.translate(100, 140)
      ctx.rotate(Math.PI)
      ctx.fillRect(1.2, 1.2, 24, 74)
      ctx.restore()
      const ink = '#7a4f0e'
      const corner = () => {
        ctx.fillStyle = ink
        ctx.font = '700 13px ' + NUMF
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        'JOKER'.split('').forEach((ch, i) => ctx.fillText(ch, 12, 16 + i * 11))
      }
      corner()
      ctx.save()
      ctx.translate(100, 140)
      ctx.rotate(Math.PI)
      corner()
      ctx.restore()
    }
    rr(ctx, 0.6, 0.6, 98.8, 138.8, 6.5)
    ctx.lineWidth = 0.8
    ctx.strokeStyle = 'rgba(40,30,20,.28)'
    ctx.stroke()
    ctx.restore()
    return
  }
  const r = (c >> 2) + 2
  const s = c & 3
  const col = SUIT_COL[s]!
  ctx.save()
  ctx.scale(w / 100, h / 140)
  rr(ctx, 0.6, 0.6, 98.8, 138.8, 6.5)
  ctx.fillStyle = '#fbf8f0'
  ctx.fill()
  ctx.lineWidth = 0.8
  ctx.strokeStyle = 'rgba(40,30,20,.28)'
  ctx.stroke()
  const idx = () => {
    ctx.fillStyle = col
    ctx.font = '700 22px ' + NUMF
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(rankLabel(r), 15, 22)
    drawSuit(ctx, s, 15, 32, 12, false)
  }
  const placeIdx = () => {
    if (!indices) return
    idx()
    ctx.save()
    ctx.translate(100, 140)
    ctx.rotate(Math.PI)
    idx()
    ctx.restore()
  }
  if (r > 10 && r < 14) {
    const img = courtImg.get(COURT[c] ?? '')
    if (img) {
      paintCourt(ctx, img, s, 100, 140, false)
      if (indices) coverIndex(ctx)
      else if (hideArtIndex) blankOriginalIndex(ctx, c)
      placeIdx()
      rr(ctx, 0.6, 0.6, 98.8, 138.8, 6.5)
      ctx.lineWidth = 0.8
      ctx.strokeStyle = 'rgba(40,30,20,.28)'
      ctx.stroke()
      ctx.restore()
      return
    }
  }
  if (r <= 10) {
    for (const [x, y] of PIPS[r]!) drawSuit(ctx, s, x!, y!, 15, y! > 70.5)
  } else if (r === 14) {
    drawSuit(ctx, s, 50, 70, s === 0 ? 44 : 38, false)
  } else {
    const x0 = 21
    const y0 = 13
    const fw = 58
    const fh = 114
    ctx.save()
    rr(ctx, x0, y0, fw, fh, 3)
    ctx.fillStyle = hexA(col, 0.08)
    ctx.fill()
    ctx.lineWidth = 1.1
    ctx.strokeStyle = col
    ctx.stroke()
    ctx.clip()
    ctx.beginPath()
    ctx.moveTo(x0, y0 + fh)
    ctx.lineTo(x0 + fw, y0)
    ctx.strokeStyle = hexA(col, 0.35)
    ctx.lineWidth = 0.6
    ctx.stroke()
    const half = () => {
      ctx.fillStyle = col
      ctx.font = '700 46px ' + NUMF
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(rankLabel(r), 40, 64)
      drawSuit(ctx, s, 63, 34, 13, false)
    }
    half()
    ctx.save()
    ctx.translate(100, 140)
    ctx.rotate(Math.PI)
    half()
    ctx.restore()
    ctx.restore()
  }
  placeIdx()
  ctx.restore()
}

export function drawBack(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save()
  ctx.scale(w / 100, h / 140)
  rr(ctx, 0.6, 0.6, 98.8, 138.8, 6.5)
  ctx.fillStyle = '#f4efe4'
  ctx.fill()
  ctx.lineWidth = 0.8
  ctx.strokeStyle = 'rgba(40,30,20,.28)'
  ctx.stroke()
  ctx.save()
  rr(ctx, 5, 5, 90, 130, 4)
  ctx.fillStyle = '#6a1e2a'
  ctx.fill()
  ctx.clip()
  ctx.strokeStyle = 'rgba(214,167,79,.42)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  for (let t = -140; t < 240; t += 6.5) {
    ctx.moveTo(t, 0)
    ctx.lineTo(t + 140, 140)
    ctx.moveTo(t, 140)
    ctx.lineTo(t + 140, 0)
  }
  ctx.stroke()
  rr(ctx, 8.5, 8.5, 83, 123, 3)
  ctx.strokeStyle = 'rgba(214,167,79,.9)'
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(50, 70, 15, 0, Math.PI * 2)
  ctx.fillStyle = '#6a1e2a'
  ctx.fill()
  ctx.strokeStyle = '#d6a74f'
  ctx.lineWidth = 1.1
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(50, 59)
  ctx.lineTo(58, 70)
  ctx.lineTo(50, 81)
  ctx.lineTo(42, 70)
  ctx.closePath()
  ctx.fillStyle = '#d6a74f'
  ctx.fill()
  ctx.restore()
  ctx.restore()
}

export function faceURL(c: number) {
  const hit = urlCache.get(c)
  if (hit) return hit
  const px = Math.round(220 * Math.min(window.devicePixelRatio || 1, 2))
  const cv = document.createElement('canvas')
  cv.width = px
  cv.height = Math.round(px * 1.4)
  const ctx = cv.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  drawFace(ctx, c, cv.width, cv.height)
  const url = cv.toDataURL()
  urlCache.set(c, url)
  return url
}

export function backURL() {
  const hit = urlCache.get('b')
  if (hit) return hit
  const px = Math.round(220 * Math.min(window.devicePixelRatio || 1, 2))
  const cv = document.createElement('canvas')
  cv.width = px
  cv.height = Math.round(px * 1.4)
  drawBack(cv.getContext('2d')!, cv.width, cv.height)
  const url = cv.toDataURL()
  urlCache.set('b', url)
  return url
}

export function hiCanvas(c: number, px: number, indices = true, hideArtIndex = false) {
  const cv = document.createElement('canvas')
  cv.width = Math.round(px)
  cv.height = Math.round(px * 1.4)
  const ctx = cv.getContext('2d')!
  if (c < 0) drawBack(ctx, cv.width, cv.height)
  else drawFace(ctx, c, cv.width, cv.height, indices, hideArtIndex)
  return cv
}
