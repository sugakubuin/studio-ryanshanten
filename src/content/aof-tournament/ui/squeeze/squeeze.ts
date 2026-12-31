const JOKER = 52
import { hiCanvas } from './cardArt.ts'

function showLargeIndex(card: number) {
  if (card === JOKER || card < 0) return false
  const rank = (card >> 2) + 2
  return rank < 11 || rank === 14
}

export type SqueezeSession = {
  destroy: () => void
  peelOpen: () => void
  isAnimating: () => boolean
}

type Pt = [number, number]

export function attachSqueeze(
  overlay: HTMLElement,
  canvas: HTMLCanvasElement,
  card: number,
  reduceMotion: boolean,
  onRevealed: () => void,
): SqueezeSession {
  let dead = false
  let dpr = 1
  let R = { x: 0, y: 0, w: 0, h: 0 }
  let radius = 8
  let face: HTMLCanvasElement | null = null
  let faceFull: HTMLCanvasElement | null = null
  let back: HTMLCanvasElement | null = null
  let S: Pt | null = null
  let P: Pt | null = null
  let p0: Pt | null = null
  let drag = false
  let anim = false
  let revealed = false
  let revealT = 0
  let raf = 0
  const ctx = canvas.getContext('2d')!

  function layout() {
    const W = overlay.clientWidth
    const H = overlay.clientHeight
    dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const cw = Math.min(W * 0.72, (H * 0.8) / 1.4, 380)
    const ch = cw * 1.4
    R = { x: (W - cw) / 2, y: (H - ch) / 2, w: cw, h: ch }
    radius = cw * 0.085
    const large = showLargeIndex(card)
    face = hiCanvas(card, cw * dpr, false, !large)
    if (large) faceFull = hiCanvas(card, cw * dpr, true)
    else if (card === JOKER) faceFull = face
    else faceFull = hiCanvas(card, cw * dpr, false)
    back = hiCanvas(-1, cw * dpr)
  }

  function rectPoly() {
    return [
      [R.x, R.y],
      [R.x + R.w, R.y],
      [R.x + R.w, R.y + R.h],
      [R.x, R.y + R.h],
    ] as Pt[]
  }

  function clipHalf(poly: Pt[], n: Pt, c: number, ge: boolean) {
    const out: Pt[] = []
    const sg = ge ? 1 : -1
    const f = (q: Pt) => (q[0] * n[0] + q[1] * n[1] - c) * sg
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!
      const b = poly[(i + 1) % poly.length]!
      const fa = f(a)
      const fb = f(b)
      if (fa >= 0) out.push(a)
      if (fa >= 0 !== fb >= 0) {
        const t = fa / (fa - fb)
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
    return out
  }

  function area(p: Pt[]) {
    let s = 0
    for (let i = 0; i < p.length; i++) {
      const a = p[i]!
      const b = p[(i + 1) % p.length]!
      s += a[0] * b[1] - b[0] * a[1]
    }
    return Math.abs(s) / 2
  }

  function pathPoly(p: Pt[]) {
    ctx.beginPath()
    p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])))
    ctx.closePath()
  }

  function curl() {
    if (!S || !P) return null
    const dx = S[0] - P[0]
    const dy = S[1] - P[1]
    const D = Math.hypot(dx, dy)
    if (D < 0.5) return null
    const n: Pt = [dx / D, dy / D]
    const ox = R.x + R.w / 2
    const oy = R.y + R.h / 2
    if ((S[0] - ox) * n[0] + (S[1] - oy) * n[1] <= 0) return null
    const pr = Math.PI * radius
    let uS: number
    if (D >= pr) uS = (D + pr) / 2
    else {
      let lo = 0
      let hi = pr
      for (let k = 0; k < 32; k++) {
        const m = (lo + hi) / 2
        if (m - radius * Math.sin(m / radius) < D) lo = m
        else hi = m
      }
      uS = (lo + hi) / 2
    }
    const C: Pt = [S[0] - uS * n[0], S[1] - uS * n[1]]
    return { n, C, D, uS, cn: C[0] * n[0] + C[1] * n[1] }
  }

  function polyShadow(poly: Pt[], blur: number, offY: number, alpha: number) {
    ctx.save()
    ctx.shadowColor = `rgba(0,0,0,${alpha})`
    ctx.shadowBlur = blur * dpr
    ctx.shadowOffsetX = 10000 * dpr
    ctx.shadowOffsetY = offY * dpr
    ctx.beginPath()
    poly.forEach((q, i) => (i ? ctx.lineTo(q[0] - 10000, q[1]) : ctx.moveTo(q[0] - 10000, q[1])))
    ctx.closePath()
    ctx.fillStyle = '#000'
    ctx.fill()
    ctx.restore()
  }

  function base() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  function draw() {
    if (dead || !face || !faceFull || !back) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (revealed) {
      const t = reduceMotion ? 1 : Math.min(1, (performance.now() - revealT) / 240)
      const s = 1 + 0.05 * (1 - t) * (1 - t)
      base()
      ctx.save()
      ctx.globalAlpha = 0.3 + 0.7 * t
      ctx.translate(R.x + R.w / 2, R.y + R.h / 2)
      ctx.scale(s, s)
      ctx.translate(-(R.x + R.w / 2), -(R.y + R.h / 2))
      ctx.shadowColor = 'rgba(0,0,0,.5)'
      ctx.shadowBlur = 26 * dpr
      ctx.shadowOffsetY = 10 * dpr
      ctx.drawImage(faceFull, R.x, R.y, R.w, R.h)
      ctx.restore()
      if (t < 1) requestAnimationFrame(draw)
      return
    }
    const cp = curl()
    if (!cp) {
      base()
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,.45)'
      ctx.shadowBlur = 24 * dpr
      ctx.shadowOffsetY = 9 * dpr
      ctx.drawImage(back, R.x, R.y, R.w, R.h)
      ctx.restore()
      return
    }
    const n = cp.n
    const cn = cp.cn
    const pr = Math.PI * radius
    const rp = rectPoly()
    const cx = R.x + R.w / 2
    const lift = Math.min(1, cp.D / (R.w * 0.25))
    const basePoly = clipHalf(rp, n, cn, false)
    if (basePoly.length > 2) {
      base()
      polyShadow(basePoly, 24, 9, 0.45)
      ctx.save()
      pathPoly(basePoly)
      ctx.clip()
      ctx.drawImage(back, R.x, R.y, R.w, R.h)
      const g = ctx.createLinearGradient(cp.C[0], cp.C[1], cp.C[0] - n[0] * R.w * 0.22, cp.C[1] - n[1] * R.w * 0.22)
      g.addColorStop(0, `rgba(0,0,0,${(0.4 * lift).toFixed(3)})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(R.x - 2, R.y - 2, R.w + 4, R.h + 4)
      ctx.restore()
    }
    const topPoly = clipHalf(rp, n, cn + pr, true)
    const topBeta = 2 * cn + pr
    const m = [1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], topBeta * n[0], topBeta * n[1]]
    if (topPoly.length > 2) {
      const scr = topPoly.map((q) => [m[0]! * q[0] + m[2]! * q[1] + m[4]!, m[1]! * q[0] + m[3]! * q[1] + m[5]!] as Pt)
      base()
      polyShadow(scr, 18, 6, 0.5)
    }
    let umax = -Infinity
    for (const q of rp) umax = Math.max(umax, q[0] * n[0] + q[1] * n[1] - cn)
    const strips = 28
    const hs = pr / strips
    for (let j = 0; j < strips; j++) {
      const ua = j * hs
      const ub = ua + hs
      if (ua > umax) break
      let poly = clipHalf(rp, n, cn + ua - 0.7, true)
      poly = clipHalf(poly, n, cn + ub + 0.7, false)
      if (poly.length < 3) continue
      const pa = radius * Math.sin(ua / radius)
      const pb = radius * Math.sin(ub / radius)
      const k = (pb - pa) / hs
      const tm = (ua + ub) / (2 * radius)
      const km = k - 1
      const beta = -km * cn + pa - k * ua
      base()
      ctx.save()
      ctx.transform(1 + km * n[0] * n[0], km * n[0] * n[1], km * n[0] * n[1], 1 + km * n[1] * n[1], beta * n[0], beta * n[1])
      pathPoly(poly)
      ctx.clip()
      if (tm < Math.PI / 2) ctx.drawImage(back, R.x, R.y, R.w, R.h)
      else {
        ctx.transform(-1, 0, 0, 1, 2 * cx, 0)
        ctx.drawImage(face, R.x, R.y, R.w, R.h)
      }
      const a = 0.55 * (1 - Math.abs(Math.cos(tm)))
      base()
      ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      if (tm > Math.PI * 0.62 && tm < Math.PI * 0.9) {
        ctx.fillStyle = `rgba(255,250,235,${(0.12 * Math.sin((((tm / Math.PI - 0.62) / 0.28) * Math.PI))).toFixed(3)})`
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      ctx.restore()
    }
    if (topPoly.length > 2) {
      base()
      ctx.save()
      ctx.transform(m[0]!, m[1]!, m[2]!, m[3]!, m[4]!, m[5]!)
      pathPoly(topPoly)
      ctx.clip()
      ctx.transform(-1, 0, 0, 1, 2 * cx, 0)
      ctx.drawImage(face, R.x, R.y, R.w, R.h)
      ctx.restore()
    }
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(() => {
      raf = 0
      draw()
    })
  }

  function liftFrac(cp: NonNullable<ReturnType<typeof curl>>) {
    return area(clipHalf(rectPoly(), cp.n, cp.cn, true)) / (R.w * R.h)
  }

  const ease = (t: number) => 1 - (1 - t) ** 3

  function tween(ms: number, f: (t: number) => void, done?: () => void) {
    anim = true
    const t0 = performance.now()
    const step = (now: number) => {
      if (dead) return
      const t = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms)
      f(t)
      draw()
      if (t < 1) requestAnimationFrame(step)
      else {
        anim = false
        done?.()
      }
    }
    requestAnimationFrame(step)
  }

  function completeReveal(Sp: Pt, n: Pt, D0: number) {
    let maxd = 0
    for (const c of rectPoly()) maxd = Math.max(maxd, (Sp[0] - c[0]) * n[0] + (Sp[1] - c[1]) * n[1])
    const Df = Math.PI * radius + 2 * maxd + 4
    S = Sp
    tween(reduceMotion ? 0 : 300, (t) => {
      const D = D0 + (Df - D0) * ease(t)
      P = [Sp[0] - D * n[0], Sp[1] - D * n[1]]
    }, () => {
      revealed = true
      revealT = performance.now()
      onRevealed()
      draw()
    })
  }

  function springBack(cp: NonNullable<ReturnType<typeof curl>>) {
    const Sp = S
    const n = cp.n
    const D0 = cp.D
    if (!Sp) return
    tween(reduceMotion ? 0 : 200, (t) => {
      const D = D0 * (1 - ease(t))
      P = [Sp[0] - D * n[0], Sp[1] - D * n[1]]
    }, () => {
      S = null
      P = null
      draw()
    })
  }

  function canvasPt(e: PointerEvent): Pt {
    const b = canvas.getBoundingClientRect()
    return [e.clientX - b.left, e.clientY - b.top]
  }

  function edgePoint(p: Pt): Pt {
    let x = Math.min(Math.max(p[0], R.x), R.x + R.w)
    let y = Math.min(Math.max(p[1], R.y), R.y + R.h)
    const cs = Math.min(R.w, R.h) * 0.2
    const nl = x - R.x < cs
    const nr = R.x + R.w - x < cs
    const nt = y - R.y < cs
    const nb = R.y + R.h - y < cs
    if ((nl || nr) && (nt || nb)) return [nl ? R.x : R.x + R.w, nt ? R.y : R.y + R.h]
    const ds = [x - R.x, R.x + R.w - x, y - R.y, R.y + R.h - y]
    const k = ds.indexOf(Math.min(...ds))
    if (k === 0) x = R.x
    else if (k === 1) x = R.x + R.w
    else if (k === 2) y = R.y
    else y = R.y + R.h
    return [x, y]
  }

  const pointers = new Set<number>()

  function onDown(e: PointerEvent) {
    pointers.add(e.pointerId)
    if (pointers.size > 1) {
      drag = false
      S = null
      P = null
      draw()
      return
    }
    if (dead || revealed || anim) return
    const p = canvasPt(e)
    const m = 44
    if (p[0] < R.x - m || p[0] > R.x + R.w + m || p[1] < R.y - m || p[1] > R.y + R.h + m) return
    S = edgePoint(p)
    P = [S[0], S[1]]
    p0 = p
    drag = true
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      /* 一部のブラウザは capture を拒否する */
    }
    if (e.pointerType !== 'touch') e.preventDefault()
    draw()
  }

  function releasePointer(e: PointerEvent) {
    pointers.delete(e.pointerId)
    endDrag()
  }

  function onMove(e: PointerEvent) {
    if (!drag || !S || !p0) return
    const p = canvasPt(e)
    P = [S[0] + p[0] - p0[0], S[1] + p[1] - p0[1]]
    schedule()
  }

  function endDrag() {
    if (!drag) return
    drag = false
    const cp = curl()
    if (!cp || !S) {
      S = null
      P = null
      draw()
      return
    }
    if (liftFrac(cp) > 0.42) completeReveal(S, cp.n, cp.D)
    else springBack(cp)
  }

  function onResize() {
    // 画面が閉じられて大きさが 0 になったときは描かない(drawImage が例外を出す)
    if (dead || anim || overlay.clientWidth === 0 || overlay.clientHeight === 0) return
    drag = false
    S = null
    P = null
    layout()
    draw()
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', releasePointer)
  canvas.addEventListener('pointercancel', releasePointer)
  const observer = new ResizeObserver(onResize)
  observer.observe(overlay)
  layout()
  draw()

  return {
    isAnimating: () => anim,
    peelOpen: () => {
      if (anim || revealed) return
      completeReveal([R.x + R.w / 2, R.y + R.h], [0, 1], 0)
    },
    destroy: () => {
      dead = true
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', releasePointer)
      canvas.removeEventListener('pointercancel', releasePointer)
    },
  }
}
