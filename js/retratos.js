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
    for (let dy = -14; dy < 15; dy += 1) for (let dx = -4; dx < 5; dx += 1) { const v = one(i, dx, dy); if (v[0] > b[0]) b = v }
    return { i, like: b[0], light: b[1] }
  }).sort((a, b) => b.like - a.like)
  return { ...top[0], gap: top[0].like - top[1].like }
}
