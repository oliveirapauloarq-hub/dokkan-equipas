// Desenha uma equipa numa imagem para partilhar. t: { title, stage, verdict, color, line, lead, team, rots, floats, notes }
// Cada carta é { name, ty, src, tag }.
const W = 1080, TY = { AGL: '#3f8cff', TEQ: '#2fbf5b', INT: '#a45cff', STR: '#ff4d4d', PHY: '#ff9a2e' }
// O "?p" evita a cópia que o service worker guardou para mostrar no ecrã, que não se pode usar num canvas.
const photo = src => fetch(`${src}?p`).then(r => r.ok ? r.blob() : null).then(b => b && createImageBitmap(b)).catch(() => null)

export async function teamImage(t) {
  const cards = [...t.team, ...t.rots.flat(), ...t.floats], pics = new Map(await Promise.all([...new Set(cards.map(c => c.src))].map(async s => [s, await photo(s)])))
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = (n, w = 400) => { g.font = `${w} ${n}px "Segoe UI",system-ui,sans-serif` }
  // Parte o texto em linhas que cabem em w; a última leva reticências se sobrar.
  const lines = (s, w, max) => {
    const out = ['']
    for (const x of s.split(/\s+/)) { const y = `${out.at(-1)} ${x}`.trim(); if (g.measureText(y).width <= w || !out.at(-1)) out[out.length - 1] = y; else out.push(x) }
    if (out.length > max) { out.length = max; out[max - 1] += '…' }
    return out
  }
  const paint = () => {
    let y = 70
    const text = (s, x, n, { w = W - 80, bold = 400, color = '#fff', max = 2, center } = {}) => { font(n, bold); g.fillStyle = color; g.textAlign = center ? 'center' : 'left'; for (const l of lines(s, w, max)) { g.fillText(l, x, y); y += n * 1.3 } }
    const face = (c, x, top, size) => {
      const p = pics.get(c.src)
      g.fillStyle = TY[c.ty] ?? '#2f56a8'; g.fillRect(x, top, size, size)
      if (p) g.drawImage(p, x + 4, top + 4, size - 8, size - 8)
      if (c.tag) { font(18, 800); g.textAlign = 'center'; g.fillStyle = '#ffc83c'; g.fillText(c.tag, x + size / 2, top + size + 22) }
    }
    const row = (title, list, x, w) => { const top = y; text(title, x, 28, { bold: 800, color: '#ffc83c', w }); list.forEach((c, i) => { const at = x + i * (w / 2) + (w / 2 - 130) / 2; face(c, at, y - 14, 130); const keep = y; y += 144; text(c.name, at + 65, 20, { w: w / 2 - 14, max: 2, center: true }); y = keep }); y = top + 270 }
    g.fillStyle = '#07102e'; g.fillRect(0, 0, W, cv.height); g.fillStyle = '#1f9e37'; g.fillRect(0, 0, W, 14)
    text(t.title, 40, 46, { bold: 800 })
    if (t.stage) text(t.stage, 40, 28, { color: '#afbee3' })
    if (t.verdict) { y += 6; text(`${t.verdict} · ${t.line}`, 40, 30, { bold: 700, color: t.color }) }
    y += 6; const size = 130, gap = (W - 80 - 7 * size) / 6
    t.team.forEach((c, i) => face(c, 40 + i * (size + gap), y, size)); y += size + 74
    const top = y; row('Rotação A', t.rots[0], 40, 480); y = top; row('Rotação B', t.rots[1], 560, 480)
    row('Flutuantes', t.floats, 40, 480)
    for (const [k, v] of t.notes) { text(k, 40, 28, { bold: 800, color: '#ffc83c' }); text(v, 40, 26, { max: 3 }); y += 12 }
    y += 14; text('Dokkan Equipas · app de fãs, previsão estimada', 40, 22, { color: '#afbee3' })
    return Math.ceil(y)
  }
  // Primeiro mede a altura, depois desenha.
  cv.width = W; cv.height = 10; const h = paint(); cv.height = h; paint()
  return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('imagem')), 'image/png'))
}
