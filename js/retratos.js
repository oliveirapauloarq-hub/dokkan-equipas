// Lê os retratos num print da box ("Character Growth") e diz que cartas são. Corre no telemóvel; o print não é enviado.
// shortcut: medidas tiradas de prints de 1080 × 2410; outro formato de ecrã pode precisar de outras. A largura é sempre ajustada a 1080.
export const COLS = 16, LINES = 13, STEP = 10, X0 = 48, Y0 = 62, WIDTH = 1080
const SCALE = 0.845, PITCH_X = 217.7, PITCH_Y = 252.8, TOP = 492, BOTTOM = 1760, RIGHT = 1050, N = COLS * LINES

// Miniatura de 250 × 250 (RGBA) reduzida a 208 pontos; 0,0,0 quer dizer transparente.
export function fingerprint(d) {
  const o = new Uint8Array(N * 3)
  for (let i = 0; i < N; i++) {
    const k = ((Y0 + Math.floor(i / COLS) * STEP) * 250 + X0 + (i % COLS) * STEP) * 4
    if (d[k + 3] > 250) for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.max(1, d[k + c])
  }
  return o
}

// Semelhança de -1 a 1. Não depende do brilho, porque as cartas no nível máximo aparecem escurecidas.
function likeness(im, x, y, p, at) {
  let n = 0, seen = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0
  for (let i = 0; i < N; i++) {
    const q = at + i * 3
    if (!p[q]) continue
    seen++
    const Y = Math.round(y + (Y0 + Math.floor(i / COLS) * STEP) * SCALE), X = Math.round(x + (X0 + (i % COLS) * STEP) * SCALE)
    if (Y < TOP || Y > BOTTOM || X < 0 || X >= RIGHT || Y >= im.height) continue
    const j = (Y * WIDTH + X) * 4
    for (let c = 0; c < 3; c++) { const s = im.data[j + c], t = p[q + c]; n++; a += s; b += t; aa += s * s; bb += t * t; ab += s * t }
  }
  if (n < seen * 1.8 || n < 150) return [-1, 1]
  const va = n * aa - a * a, vb = n * bb - b * b
  return va > 0 && vb > 0 ? [(n * ab - a * b) / Math.sqrt(va * vb), a / b] : [-1, 1]
}

export function findRows(im, px, count) {
  let best = [-9, 0]
  for (let y = 484; y < 737; y += 6) {
    const s = [0, 1, 2, 3, 4].map(k => { let m = -1; for (let i = 0; i < count; i += 1) { const v = likeness(im, -1 + (k % 2) * PITCH_X, y + k * PITCH_Y, px, i * N * 3)[0]; if (v > m) m = v } return m }).sort((p, q) => q - p)
    const total = s[0] + s[1] + s[2] + s[3]
    if (total > best[0]) best = [total, y]
  }
  return best[1]
}

export function readCell(im, px, count, y0, row, col) {
  const x = -1 + col * PITCH_X, y = y0 + row * PITCH_Y, one = (i, dx, dy) => likeness(im, x + dx, y + dy, px, i * N * 3)
  const first = []
  for (let i = 0; i < count; i++) first.push([Math.max(one(i, 0, 0)[0], one(i, 0, -6)[0], one(i, 0, 6)[0]), i])
  const top = first.sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, i]) => {
    let b = [-1, 1]
    for (let dy = -14; dy < 15; dy += 1) for (let dx = -4; dx < 5; dx += 1) { const v = one(i, dx, dy); if (v[0] > b[0]) b = [...v, dy] }
    return { i, like: b[0], light: b[1], dy: b[2] ?? 0 }
  }).sort((a, b) => b.like - a.like)
  return { ...top[0], gap: top[0].like - top[1].like }
}

export const sure = r => r.like >= 0.6 && r.gap >= 0.12

// ---- vídeo da box a deslizar ----
const QY = 4, QX = 24, QH = Math.floor((BOTTOM - TOP) / QY), QW = Math.floor(RIGHT / QX), REACH = 190
function thumb(im) {
  const o = new Float32Array(QH * QW)
  for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) { const j = ((TOP + y * QY) * WIDTH + x * QX) * 4; o[y * QW + x] = im.data[j] + im.data[j + 1] + im.data[j + 2] }
  return o
}
// Quantos pixels a lista andou entre duas imagens, e a semelhança (1 = igual).
function shift(a, b) {
  let best = [-1, 0]
  for (let d = -REACH; d <= REACH; d++) {
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0
    for (let y = Math.max(0, -d); y < Math.min(QH, QH - d); y += 2) for (let x = 0; x < QW; x++) { const p = a[(y + d) * QW + x], q = b[y * QW + x]; n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q }
    const v = (n * ab - sa * sb) / Math.sqrt(Math.max(1, n * aa - sa * sa) * Math.max(1, n * bb - sb * sb))
    if (v > best[0]) best = [v, d * QY]
  }
  return best
}

// Recebe as imagens do vídeo por ordem. Segue a lista a andar e lê cada retrato uma só vez.
// lost: vezes em que a lista andou depressa demais e pode ter falhado linhas.
export function follow(px, count) {
  const out = { cells: [], lost: 0, unread: 0 }
  let prev = null, y0 = null, seen = new Map(), wait = 0
  const close = () => { for (const c of seen.values()) if (!c.ok && c.like > 0.55) out.unread++; seen = new Map() }
  // Devolve quantos pixels a lista andou, ou null se perdeu o fio e vale a pena tentar uma imagem mais próxima (sem force).
  out.feed = (im, force = true) => {
    if (im.height < BOTTOM) return 0
    const now = thumb(im), [like, d] = prev ? shift(prev, now) : [-1, 0]
    if (y0 !== null && like <= 0.7 && !force) return null
    prev = now
    if (y0 !== null && like > 0.7) y0 -= d
    else {
      if (y0 !== null) { out.lost++; y0 = null; close(); wait = 0 }
      // Ainda não é a box: não procura outra vez em ecrãs parados nem em todas as imagens. Avança devagar para não perder o início.
      if (wait > 0) { if (like < 0.98 || d) wait--; return Infinity }
      y0 = findRows(im, px, count)
    }
    let read = 0, good = 0
    for (let k = Math.ceil((442 - y0) / PITCH_Y); y0 + k * PITCH_Y <= 1604; k++) for (let col = 0; col < 5; col++) {
      const id = k * 5 + col, c = seen.get(id) ?? { tries: 0, like: 0 }
      if (c.ok) { good++; continue }
      if (c.tries >= 5) continue
      const r = readCell(im, px, count, y0, k, col)
      read++; c.tries++; c.like = Math.max(c.like, r.like); seen.set(id, c)
      if (sure(r)) { c.ok = true; good++; out.cells.push(r); if (Math.abs(r.dy) > 3) y0 += r.dy }
    }
    if (read && !good) { y0 = null; seen = new Map(); wait = 3; return Infinity }
    return Math.abs(d)
  }
  out.end = close
  return out
}
