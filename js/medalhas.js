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
  for (const g of missions) for (const m of g.list) for (const [n, , card] of m.rw) if (!card && !fights.has(n)) add(n, { key: `missao/${m.id}`, name: `Missão: ${m.d || m.n}` })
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

// Ordem por que evoluir a box. mine: [[carta, estado]] por completar; plan: passos do plano da box, do que mais ajuda para o que menos ajuda;
// can(combate): 2 passa, 1 não se sabe ou é arriscado, 0 não passa. Uma carta que ainda não dá para evoluir espera pelas que a tornam possível.
export function sequence(mine, plan, can, map) {
  const passed = new Set(), left = new Map(mine.map(([c, o]) => { const l = steps(c.path), done = progress(l, c, o); return [c.id, { c, list: l, done }] })), waiting = plan.map((s, n) => ({ ...s, n })), out = []
  const power = s => passed.has(s.key) ? 2 : s.key.startsWith('missao/') ? 1 : can(s.key)
  const from = (x, n) => { const l = map.get(n) ?? [], own = l.filter(s => s.for?.includes(x.c.id)); return own.length ? own : l }
  const best = (x, n) => from(x, n).reduce((a, s) => Math.max(a, power(s)), from(x, n).length ? 0 : 1)
  const ok = x => Math.min(2, ...x.list.slice(x.done).flatMap(s => s.medals.map(([n]) => best(x, n))))
  const put = (x, extra = {}) => {
    // Só os combates mais seguros para cada medalha, e desses os que juntos as dão todas.
    const step = x.list[x.done], safe = step && new Map(step.medals.map(([n]) => [n, from(x, n).filter(s => power(s) === best(x, n))])), w = step && where(step, safe, x.c.id)
    out.push({ c: x.c, i: x.done, step, at: w ? w.list.slice(0, w.main) : [], ok: ok(x), wins: [], team: [], ...extra }); left.delete(x.c.id)
  }
  while (waiting.length) {
    const need = s => s.cards.filter(i => left.has(i)), free = waiting.filter(s => !waiting.some(y => y !== s && y.cards.some(i => s.team.includes(i) && !s.cards.includes(i))))
    const rate = s => Math.min(2, ...need(s).map(i => ok(left.get(i)))), s = free.reduce((a, b) => rate(b) > rate(a) ? b : a, free[0] ?? waiting[0]), cards = need(s)
    const goes = out.length + cards.length
    cards.forEach((i, k) => put(left.get(i), k === cards.length - 1 ? { wins: s.wins, team: s.team } : { goes }))
    waiting.splice(waiting.indexOf(s), 1)
    // As vitórias de um passo contam com as cartas de todos os anteriores.
    for (const y of plan.slice(0, waiting.length ? Math.min(...waiting.map(z => z.n)) : plan.length)) y.wins.forEach(k => passed.add(k))
  }
  const rest = [...left.values()].map(x => [ok(x), x]).sort((a, b) => b[0] - a[0] || (b[1].c.r === 'LR') - (a[1].c.r === 'LR') || (a[1].list.length - a[1].done) - (b[1].list.length - b[1].done))
  rest.forEach(([, x]) => put(x))
  return out
}

// Desenhos da carta em cada etapa: [antes de evoluir, depois do 1.º passo, ...]. O EZA não muda o desenho.
export function stages(c) {
  const ids = [c.path[0]?.match(/\{(\d+)\}/)?.[1], ...steps(c.path).filter(x => x.kind === 'z' || x.kind === 'dokkan').map(x => x.id)].filter(Boolean).map(Number)
  return ids.filter((x, i) => x !== ids[i - 1]).map(i => Math.floor(i / 10) * 10)
}

// Cartas grátis que sobem o super ataque de c. fam: { forma: raridade } das cartas que servem; rates: percentagem por raridade;
// cardOf(forma) → carta; places(carta) → [{ on }], on: 2 dá para repetir agora, 1 só uma vez ou só às vezes, 0 fechado.
export function farm(c, fam, rates, cardOf, places) {
  const by = new Map()
  for (const [id, r] of Object.entries(fam)) { const k = cardOf(+id); if (k?.free) by.set(k, [...(by.get(k) ?? []), [+id, r]]) }
  return [...by].map(([k, l]) => {
    // Uma cópia da própria carta dá sempre 100%.
    const drop = +(k.path[0]?.match(/\{(\d+)\}/)?.[1] ?? k.id), all = l.map(([id, r]) => [r, k === c ? 100 : rates[r], id === drop]).sort((a, b) => a[0] - b[0] || b[2] - a[2])
    const at = places(k)
    return { c: k, rates: all.filter((x, i) => !i || x[1] !== all[i - 1][1]), at, on: Math.max(-1, ...at.map(p => p.on)) }
  }).filter(x => x.rates.at(-1)[1] > 0).sort((a, b) => b.on - a.on || b.rates[0][1] - a.rates[0][1] || b.rates.at(-1)[1] - a.rates.at(-1)[1])
}
