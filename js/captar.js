// Descobre que carta e que links estão num ecrã do jogo a partir do texto lido. Só aceita o que bate quase todo.
const words = s => s.toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)

// items: [{ kind, id, text }]. O peso de uma palavra é maior quanto mais rara for; os números pesam muito (Android #17 e #18 são cartas diferentes).
export function index(items) {
  const df = new Map(), list = items.map(x => { const w = new Set(words(x.text)); w.forEach(k => df.set(k, (df.get(k) ?? 0) + 1)); return { ...x, w } })
  const weight = k => Math.log(1 + items.length / (df.get(k) ?? 0.5)) * (/^\d+$/.test(k) ? 2 : 1), by = new Map()
  for (const x of list) { x.sum = 0; for (const k of x.w) { x.sum += weight(k); by.has(k) ? by.get(k).push(x) : by.set(k, [x]) } }
  return { by, weight }
}

// Junta de 1 a 4 linhas seguidas e fica, em cada zona do ecrã, com o texto do jogo mais parecido.
export function match({ by, weight }, text, { min = 0.78, most = 12 } = {}) {
  const lines = text.split('\n').map(words).filter(l => l.length), hits = []
  for (let i = 0; i < lines.length; i++) for (let n = 1; n <= 4 && i + n <= lines.length; n++) {
    const w = new Set(lines.slice(i, i + n).flat()), sum = [...w].reduce((a, k) => a + weight(k), 0), got = new Map()
    for (const k of w) for (const x of by.get(k) ?? []) got.set(x, (got.get(x) ?? 0) + weight(k))
    for (const [x, g] of got) { const s = 2 * g / (sum + x.sum); if (s >= min) hits.push({ x, s, i, n }) }
  }
  const out = [], used = new Set(), seen = new Set()
  for (const h of hits.sort((a, b) => b.s - a.s || b.x.sum - a.x.sum)) {
    const rows = Array.from({ length: h.n }, (_, k) => h.i + k)
    if (seen.has(h.x) || rows.some(r => used.has(r))) continue
    // Cartas com o mesmo título e nome saem juntas.
    const twins = hits.filter(o => o.i === h.i && o.n === h.n && o.s === h.s && o.x !== h.x).map(o => o.x)
    rows.forEach(r => used.add(r)); [h.x, ...twins].forEach(x => seen.add(x))
    out.push({ ...h, twins })
    if (out.length >= most) break
  }
  return out.sort((a, b) => a.i - b.i).map(({ x, s, i, twins }) => ({ kind: x.kind, id: x.id, like: s, line: i, same: twins.map(t => ({ kind: t.kind, id: t.id })) }))
}

// Links escritos no ecrã, pelo nome completo. links: [[id, nome]].
export function linksIn(links, text) {
  const flat = ` ${words(text).join(' ')} `
  return links.filter(([, n]) => flat.includes(` ${words(n).join(' ')} `)).map(l => l[0])
}
