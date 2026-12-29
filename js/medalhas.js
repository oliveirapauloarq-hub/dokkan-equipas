// Medalhas de cada evolução e onde se ganham.
const KIND = [[/^Super Extreme Z-Awakening/, 'Super EZA', 'seza'], [/^Extreme Z-Awakening/, 'EZA', 'eza'], [/^Dokkan Awakening/, 'Dokkan Awakening', 'dokkan'], [/^Z-Awakening/, 'Z-Awakening', 'z']]

// "Dokkan Awakening into [Título] Nome {id} (Awakening Medals: A x77, B x3)" → { kind, name, to, medals: [[nome, quantidade]] }
export const steps = path => path.flatMap(p => {
  const k = KIND.find(([re]) => re.test(p))
  if (!k) return []
  const list = p.match(/ \(Awakening Medals: (.+)\)$/)?.[1] ?? '', to = p.match(/ into (.+?) \{(\d+)\}/)
  return [{ name: k[1], kind: k[2], to: to?.[1] ?? '', id: +(to?.[2] ?? 0), medals: [...list.matchAll(/(.+?) x(\d+)(?:, |$)/g)].map(m => [m[1], +m[2]]) }]
})

// Medalha → combates que a dão: { key, name, level }.
export function sources(events, zb, missions = []) {
  const map = new Map(), add = (n, s) => map.has(n) ? map.get(n).push(s) : map.set(n, [s])
  for (const a of events) for (const q of a.quests) for (const n of q.drops ?? []) add(n, { key: `fase/${q.id}`, name: `${a.name}: ${q.name}`, diff: q.diff })
  for (const z of zb) {
    for (const [n, level] of z.med ?? []) add(n, { key: `${z.senemy ? 'zn' : 'z'}/${z.id}`, name: `Extreme Z-Battle: ${z.name}`, level, for: z.for })
    for (const [n, level] of z.smed ?? []) add(n, { key: `z/${z.id}`, name: `Super Extreme Z-Battle: ${z.name}`, level, for: z.for })
  }
  // As missões só contam para medalhas que nenhum combate dá.
  const fights = new Set(map.keys())
  for (const g of missions) for (const m of g.list) for (const [n] of m.rw) if (!fights.has(n)) add(n, { key: `missao/${m.id}`, name: `Missão: ${m.d || m.n}` })
  return map
}

// Junta por combate as medalhas de um passo; o combate feito para a carta vem primeiro. lost: medalhas sem origem conhecida.
export function where(step, map, id) {
  const by = new Map(), lost = []
  for (const [n] of step.medals) {
    let l = map.get(n) ?? []
    if (l.some(s => s.for?.includes(id))) l = l.filter(s => s.for?.includes(id))
    if (!l.length) lost.push(n)
    for (const s of l) { if (!by.has(s.key)) by.set(s.key, { ...s, gives: [] }); by.get(s.key).gives.push([n, s.level]) }
  }
  // Primeiro os combates que, juntos, dão todas as medalhas; depois os restantes.
  const rest = [...by.values()].sort((a, b) => b.gives.length - a.gives.length), list = [], got = new Set(), fresh = s => s.gives.filter(([n]) => !got.has(n)).length
  while (rest.length) {
    const best = rest.reduce((a, b) => fresh(b) > fresh(a) ? b : a)
    if (!fresh(best)) break
    list.push(best); rest.splice(rest.indexOf(best), 1); best.gives.forEach(([n]) => got.add(n))
  }
  return { list: [...list, ...rest], main: list.length, lost }
}

// Passos que fazem a própria carta (Z-Awakening e Dokkan). Os seguintes são o EZA, o Super EZA ou outra carta.
const own = (list, c) => list.findLastIndex(x => x.id === c.id) + 1

// Quantos passos já estão feitos.
export function progress(list, c, o) {
  const n = own(list, c), i = list.findIndex(x => x.kind === o?.form)
  return !o ? 0 : i >= 0 ? i + 1 : o.todo ? Math.min(o.step ?? 0, n) : n
}

// Forma da carta antes de um passo; null enquanto ainda não chegou à evolução final.
export const before = (list, c, i) => i < own(list, c) ? null : list.slice(0, i).findLast(x => x.kind === 'eza' || x.kind === 'seza')?.kind ?? 'base'

// Carta marcada com os primeiros `done` passos feitos.
export function advance(list, c, o, done) {
  const { todo, step, ...rest } = o, form = before(list, c, done)
  return form ? { ...rest, form } : { ...rest, form: 'base', todo: true, step: done }
}
