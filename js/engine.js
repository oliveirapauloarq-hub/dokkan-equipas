// Motor de equipas. Os valores são estimativas feitas a partir do texto das cartas, não uma simulação do combate.
// Os Android com o WebView por atualizar ainda não têm isto.
Map.groupBy ??= (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]) } return m }
const TYPES = ['AGL', 'TEQ', 'INT', 'STR', 'PHY']
const CHANCE = { great: 70, high: 50, medium: 30, rare: 20, low: 15 }
// [texto, normal, com EZA], ao nível máximo do super. Fonte: dokkanstats.com/en/guides/super-attack-multipliers-4qw796
const DAMAGE = [['super-ultimate', 740, 840], ['super-intense', 740, 840], ['ultimate', 740, 840], ['mega-colossal', 570, 620], ['colossal', 425, 450], ['immense', 505, 630], ['supreme', 430, 530], ['extreme', 355, 430], ['mass', 355, 430], ['huge', 290, 340], ['destructive', 290, 340], ['', 200, 300]]

const quoted = s => [...s.matchAll(/"([^"]+)"/g)].map(m => m[1])

// ---- líder ----
function target(text) {
  const t = { cats: quoted(text), types: TYPES.filter(x => new RegExp(`\\b${x}\\b`).test(text)), cls: ['Super', 'Extreme'].filter(x => new RegExp(`\\b${x}\\b(?! Attack)`).test(text)), all: /All Types|All allies/i.test(text) }
  return t.cats.length || t.types.length || t.cls.length || t.all ? t : null
}
const hits = (t, c) => t.all || c.catNames.some(x => t.cats.includes(x)) || (t.types.length ? t.types.includes(c.ty) && (!t.cls.length || t.cls.includes(c.cl)) : t.cls.includes(c.cl))

export function parseLeader(text = '') {
  const out = [], re = /((?:HP|ATK|DEF)(?:(?:, | & | and )(?:HP|ATK|DEF))*) \+(\d+)(%?)/g
  let from = 0, current = null
  for (const m of text.matchAll(re)) {
    const before = text.slice(from, m.index), plus = /plus an additional/.test(before)
    from = m.index + m[0].length
    const rest = text.slice(from), next = rest.search(/(?:HP|ATK|DEF)\b[^"]*? \+\d/)
    const after = next < 0 ? rest : rest.slice(0, next)
    const t = plus ? target(after.match(/for characters who[^;]*?Categor(?:y|ies)|for [^,;]*(?:Type|Class)[^,;]*/)?.[0] ?? '') ?? current : target(before) ?? current
    if (!plus && t) current = t
    if (t && m[3]) out.push({ t, plus, base: plus ? current : null, hp: /HP/.test(m[1]) ? +m[2] : 0, atk: /ATK/.test(m[1]) ? +m[2] : 0, def: /DEF/.test(m[1]) ? +m[2] : 0 })
  }
  return out
}

export function boost(leader, c) {
  const best = { hp: 0, atk: 0, def: 0 }, add = { hp: 0, atk: 0, def: 0 }
  for (const r of leader) if (hits(r.t, c) && (!r.base || hits(r.base, c))) for (const k in best) r.plus ? add[k] += r[k] : best[k] = Math.max(best[k], r[k])
  return { hp: best.hp + add.hp, atk: best.atk + add.atk, def: best.def + add.def }
}

// ---- passiva ----
function when(h) {
  const c = { w: 1, from: 1, to: 99, cats: [], need: 0, every: false }
  if (!h || /^Basic effect/i.test(h)) return c
  let m
  if ((m = h.match(/(?:from|after) the (\d+)(?:st|nd|rd|th) turn/i))) c.from = +m[1]
  if ((m = h.match(/for (\d+) turns? from/i))) c.to = +m[1]
  if ((m = h.match(/(?:until|up to|within) the (\d+)(?:st|nd|rd|th) turn/i))) c.to = +m[1]
  c.every = /^(?:for every|per |with each|for each)/i.test(h)
  if ((m = h.match(/HP is (\d+)% or (more|less)/i))) c.w *= m[2] === 'more' ? (+m[1] > 80 ? 0.5 : 0.85) : (+m[1] >= 80 ? 0.5 : 0.1)
  if (/Ki Spheres? obtained/i.test(h)) c.w *= 0.7
  if (/Active Skill|reviv|K\.?O|final blow|standby/i.test(h)) c.w *= 0.3
  if (/enem(?:y|ies)/i.test(h) && !/attacked enemy|enemy's attack/i.test(h)) c.w *= 0.6
  if (/\d(?:st|nd|rd) attacker/i.test(h)) c.w *= 0.6
  if (/all(?:y|ies)|team/i.test(h) && quoted(h).length) {
    c.cats = quoted(h); c.all = /all allies/i.test(h)
    c.need = c.all ? 6 : +(h.match(/(\d+) or more/)?.[1] ?? 1)
    if (/same turn/i.test(h)) c.w *= 0.8
  }
  return c
}

// Bónus da fase de ataque ("ao atacar", "por cada ataque recebido"…): multiplicam os do início do turno, não se somam.
// shortcut: as esferas apanhadas contam no início do turno, porque as fontes não dizem; mudar se aparecer confirmação.
const inAttack = h => /\battack(?:s|ing|ed)?\b|\bevad/i.test(h.replace(/attacking in the same turn/gi, ''))
// Destes, os que só contam depois de a própria carta atacar.
const ownAttack = h => inAttack(h) && !/receiv|evad|in battle/i.test(h)
export function parsePassive(text = '') {
  const fx = []
  let cond = when('')
  for (const raw of text.replace(/\n+(?![-*\n])/g, ' ').split('\n')) {
    const line = raw.trim()
    if (/^\*[^*].*\*$/.test(line)) { cond = { ...when(line.slice(1, -1)), late: inAttack(line), own: ownAttack(line) }; continue }
    if (!line) continue
    const forever = line.includes('[∞]'), once = line.includes('[1x]')
    const cut = line.search(/\b(?:All )?allies'|\ballies' |for allies whose/i), self = cut < 0 ? line : /^(?:- )?(?:\[[^\]]+\] )*(?:All allies|"|Super Class|Extreme Class|[A-Z]{3} Type)/.test(line) ? '' : line.slice(0, cut)
    const inner = when(line), tail = line.match(/(?:when|for every|with each|after|upon|per) .*$/i)?.[0] ?? '', base = { ...cond, late: cond.late || inAttack(tail), own: cond.own || ownAttack(tail), from: Math.max(cond.from, inner.from), turns: +(line.match(/for (\d+) turns/)?.[1] ?? 0), once, forever }
    const perAlly = line.match(/per (?:"[^"]+"(?: or )?)+ Category ally/i)
    const push = (k, v, max) => fx.push({ ...base, ...(perAlly && { every: true, cats: quoted(perAlly[0]), need: 0, ally: true }), ...(cond.every && cond.cats.length && { ally: true, need: 0 }), k, v, max: max ? +max : 0 })
    const scan = (s, pre) => {
      for (const m of s.matchAll(/((?:ATK|DEF)(?: & DEF)?) (\d+)%([↑↓]?)(?: \(up to (\d+)%\))?/g)) {
        if (m[3] === '↓' && pre) continue
        const sign = m[3] === '↓' ? -1 : 1
        if (/ATK/.test(m[1])) push(pre + 'atk', sign * m[2], m[4])
        if (/DEF/.test(m[1])) push(pre + 'def', sign * m[2], m[4])
      }
      for (const m of s.matchAll(/Damage reduction rate (\d+)%(?:↑)?(?: \(up to (\d+)%\))?/gi)) push(pre + 'dr', +m[1], m[2])
      for (const [k, re] of [['dodge', 'evading'], ['crit', 'performing a critical hit']]) {
        const m = s.match(new RegExp(`(?:(great|high|medium|rare|low) )?chance of ${re}[^,]*?(?:(\\d+)%(?:↑)?(?: \\(up to (\\d+)%\\))?|$|,| and )`, 'i'))
        if (m) push(pre + k, +(m[2] ?? CHANCE[m[1]?.toLowerCase()] ?? 30), m[3])
      }
    }
    scan(self, '')
    if (self !== line) scan(line, 'team_')
    if (/^- (?:\[[^\]]+\] )*Performs a critical hit/i.test(line)) push('crit', 100)
    if (/^- (?:\[[^\]]+\] )*Evades/i.test(line)) push('dodge', 100)
    if (/Guards all attacks/i.test(line)) push('guard', 100)
    const extra = line.match(/(?:(\w+) chance of launching|Launches) (an|\d+)? ?additional/i)
    if (extra) push('extra', extra[1] ? CHANCE[extra[1].toLowerCase()] ?? 40 : 100)
    if (/Recovers? .*HP|HP recover/i.test(line)) push('heal', Math.min(100, +(line.match(/(\d+)%/)?.[1] ?? 10)))
    if (/stun|seals?\b|interrupts|(?:enem\w+['’]s?|attacked enemy).*(?:ATK|DEF).*↓|lowers? ATK/i.test(line)) push('control', /stun|seal/i.test(line) ? 40 : 20)
    const ki = !cut || self ? self.match(/Ki \+(\d+)/) : null
    if (ki) push('ki', +ki[1])
  }
  return fx
}

export function parseSA(list = []) {
  let best = { mult: 0 }
  for (const s of list) {
    const d = s.d.toLowerCase(), eza = /extreme\)/i.test(s.n)
    const word = DAMAGE.find(([w]) => d.includes(w ? `${w} damage` : 'damage'))
    if (!word) continue
    const perma = /raises atk[^.]*?(?!for)/.test(d) && !/for \d+ turns?/.test(d.match(/raises[^.]*?(?=causes|$)/)?.[0] ?? '')
    const up = k => { const m = d.match(new RegExp(`(massively |greatly )?raises (?:atk & def|${k})`)); return m ? { massively: 100, greatly: 50 }[m[1]?.trim()] ?? (m[0].includes('&') ? 20 : 30) : 0 }
    const turns = +(d.match(/for (\d+) turns?/)?.[1] ?? (perma ? 99 : 1))
    // Um aumento permanente já vem dentro do multiplicador anunciado: tira-se uma vez, porque volta a entrar em at().
    const x = { mult: word[eza ? 2 : 1] - (turns > 90 ? up('atk') : 0), atk: up('atk'), def: up('def'), turns, control: /stun|seal/.test(d) ? 40 : /lowers? atk|lowers atk/.test(d) ? 20 : 0 }
    if (x.mult >= best.mult) best = x
  }
  return best
}

// ---- carta pronta a avaliar ----
const DUPES = { 0: 0.4, 1: 0.55, 2: 0.7, 3: 0.85, 4: 1 }
export function forms(c) { return ['base', ...(c.eza ? ['eza'] : []), ...(c.seza ? ['seza'] : [])] }

export function unit(c, own, names) {
  const f = { ...c.base, ...(own.form !== 'base' ? c.eza : null), ...(own.form === 'seza' ? c.seza : null) }
  const s = k => (own.form !== 'base' && c.st[k].eza) || c.st[k].max, p = DUPES[own.dupes ?? 0]
  const sa = parseSA(f.sa)
  if (sa.mult) sa.mult += 50 * p // 5% por nível do "Super Attack Boost", que chega a 10 com o potencial todo aberto
  return {
    ...c, own, f, catNames: c.cats.map(i => names.cats.get(i)), leader: parseLeader(f.leader), fx: parsePassive(f.pd), sa,
    hp0: s('hp') + (c.hp?.[0] ?? 0) * p, atk0: s('atk') + (c.hp?.[1] ?? 0) * p, def0: s('def') + (c.hp?.[2] ?? 0) * p,
    kiMul: Math.max(...Object.values(c.ki ?? { 12: 140 })) / 100,
  }
}

// Estado de uma carta no turno t. Uma carta fixa entra de dois em dois turnos.
export function at(u, t, team, lead = { atk: 200, def: 200, hp: 200 }, link = { atk: 0, def: 0, ki: 0 }, support = { atk: 0, def: 0, dr: 0 }) {
  const v = { atk: 0, def: 0, dr: 0, dodge: 0, crit: 0, guard: 0, extra: 0, heal: 0, control: u.sa.control ?? 0, ki: 0, team_atk: 0, team_def: 0, team_dr: 0, team_dodge: 0, team_crit: 0, late_atk: 0, late_def: 0 }
  let pre = 0 // bónus de DEF que ainda não existe quando os inimigos batem antes de a carta atacar
  const seen = Math.ceil(t / 2), others = team ? team.filter(x => x !== u) : null
  for (const e of u.fx) {
    if (t < e.from || t > e.to) continue
    let w = e.w, n = 1
    if (e.cats.length) {
      const have = others ? others.filter(x => x.catNames.some(c => e.cats.includes(c))).length : 3
      if (e.ally) n = have
      else if (have < e.need) continue
    }
    if (e.every && !e.ally) n = e.forever ? seen * 2 : 2
    else if (e.forever && !e.ally) n = e.max ? seen : 1
    if (e.once && !e.forever && e.turns && t > e.from + e.turns) continue
    const x = Math.min(e.max || (e.every && !e.ally && !e.forever ? e.v * 3 : Infinity), Math.abs(e.v) * n) * Math.sign(e.v) * w
    const k = e.late && (e.k === 'atk' || e.k === 'def') ? 'late_' + e.k : e.k
    if (k === 'late_def' && e.own && x > 0) pre += x - (e.forever && seen > 1 && !e.ally ? Math.min(x, e.max || Infinity, e.v * (e.every ? (seen - 1) * 2 : e.max ? seen - 1 : 1) * w) : 0)
    v[k] = ['guard', 'extra', 'heal', 'control'].includes(e.k) ? Math.max(v[k], x) : (v[k] ?? 0) + x
  }
  const stack = u.sa.turns > 90 ? seen : Math.min(seen, Math.ceil(u.sa.turns / 2)) || 0
  const cap = (x, m) => Math.max(0, Math.min(m, x))
  const pct = x => 1 + Math.max(-90, x) / 100
  const atk = u.atk0 * pct(lead.atk) * pct(v.atk + support.atk) * pct(v.late_atk) * pct(link.atk) * u.kiMul * (u.sa.mult + (u.sa.atk ?? 0) * stack) / 100
  const crit = cap(v.crit + (link.crit ?? 0), 100) / 100
  const def = u.def0 * pct(lead.def) * pct(v.def + support.def) * pct(link.def)
  return {
    def: def * pct(v.late_def) * (1 + (u.sa.def ?? 0) * stack / 100), pre: def * pct(v.late_def - pre) * (1 + (u.sa.def ?? 0) * Math.max(0, stack - 1) / 100), raw: atk, atk: atk * (1 + crit * 0.875), peak: atk * (crit > 0.4 ? 1.875 : 1), dmg: atk * (1 + crit * 0.875) * (1 + v.extra / 100 * 0.7),
    dr: cap(v.dr + support.dr + (link.dr ?? 0), 90), dodge: cap(v.dodge + (link.dodge ?? 0), 100), crit: crit * 100, guard: v.guard, extra: v.extra, heal: v.heal, control: v.control, ki: v.ki + link.ki, team: { atk: v.team_atk, def: v.team_def, dr: v.team_dr },
  }
}

const ADV = { AGL: 'STR', STR: 'PHY', PHY: 'INT', INT: 'TEQ', TEQ: 'AGL' }
// Multiplicador de tipo de um ataque. Quem ataca em desvantagem ainda bate em guarda (metade do dano).
export function typeOf(from, to) {
  const strong = ADV[from.ty] === to.ty, weak = ADV[to.ty] === from.ty, other = !!from.cl && !!to.cl && from.cl !== to.cl
  return { mul: strong ? (other ? 1.5 : 1.25) : weak ? (other ? 1 : 0.9) : other ? 1.15 : 1, guard: weak }
}
// Dano recebido de um golpe do inimigo. O jogo varia cada golpe entre 1,00 e 1,03: conta o meio.
export function taken(s, u, e, mult = 1) {
  const guard = s.guard >= 60, type = typeOf(e, u)
  return Math.max(0, e.atk * mult * (guard ? 0.8 : type.mul) * 1.015 * (1 - s.dr / 100) - s.def) * (guard || type.guard ? 0.5 : 1)
}
// Antes de a carta atacar, a defesa ainda não tem o que o ataque lhe dá.
export const early = s => ({ ...s, def: s.pre ?? s.def })
// Dano feito ao inimigo num turno: a defesa sai antes da redução de dano, e o crítico ignora a defesa e a guarda.
export function given(s, u, e, dr = enemyDr(e)) {
  const type = typeOf(u, e), crit = s.crit / 100
  return ((1 - crit) * Math.max(0, s.raw * type.mul - e.def) * (type.guard ? 0.5 : 1) + crit * s.raw * 1.875) * (1 - dr / 100) * (1 + s.extra / 100 * 0.7)
}

export const MODES = {
  win: { n: 'Feita para este evento', i: '🏆', d: 'Cartas trocadas uma a uma até o combate estimado correr o melhor possível.', t: [1, 3, 5, 7], s: s => 0.55 * L(s.wall) + 0.45 * L(s.dmg) },
  bal: { n: 'Equilibrada', i: '⚖️', d: 'Boa defesa e bom dano. A escolha segura.', t: [1, 3, 5, 7], s: s => 0.55 * L(s.wall) + 0.45 * L(s.dmg) + s.team.atk / 400 + s.team.def / 400 },
  dr: { n: 'Redução de dano', i: '🛡️', d: 'O máximo de redução de dano nas passivas.', t: [1, 3, 5, 7], s: s => s.dr / 18 + 0.2 * L(s.wall) + s.team.dr / 10 },
  def: { n: 'Melhor defesa', i: '🧱', d: 'Aguentar ao máximo durante toda a batalha.', t: [1, 3, 5, 7, 9], s: s => L(s.wall) + s.guard / 300 + s.dodge / 300 + s.team.def / 150 },
  def5: { n: 'Defesa até ao turno 5', i: '⏱️', d: 'Fortes logo à entrada, sem depender de acumular.', t: [1, 1, 2, 3, 5], s: s => L(s.wall) + s.guard / 300 + s.dodge / 300 + s.team.def / 150 },
  long: { n: 'Batalha longa', i: '⛰️', d: 'Cartas que acumulam e ficam enormes a partir do turno 7.', t: [5, 9, 13, 17], s: s => 0.7 * L(s.wall) + 0.3 * L(s.dmg) },
  one: { n: 'One shot', i: '💥', d: 'Todo o dano concentrado no melhor turno.', t: [1, 3], s: s => L(s.peak) + s.team.atk / 150 },
  atk: { n: 'Mais dano', i: '🔥', d: 'Dano alto e constante em todos os turnos.', t: [1, 3, 5, 7], s: s => L(s.dmg) + s.team.atk / 200 },
  dodge: { n: 'Esquiva', i: '💨', d: 'Evitar os ataques em vez de os aguentar.', t: [1, 3, 5], s: s => s.dodge / 14 + 0.3 * L(s.wall) },
  heal: { n: 'Cura e sobrevivência', i: '💚', d: 'Recuperar HP sem perder defesa.', t: [1, 3, 5, 7], s: s => Math.min(s.heal, 50) / 12 + 0.5 * L(s.wall) },
  ctrl: { n: 'Controlo', i: '🔒', d: 'Atordoar, selar e baixar o ataque do inimigo.', t: [1, 3, 5], s: s => s.control / 12 + 0.4 * L(s.wall) },
  link: { n: 'Links e Ki', i: '🔗', d: 'Super ataques garantidos, com muitos links ativos.', t: [1, 3, 5], link: 4, s: s => 0.3 * L(s.wall) + 0.3 * L(s.dmg) + s.ki / 8 },
  free: { n: 'Só cartas grátis', i: '🎁', d: 'Apenas cartas que se obtêm sem summons.', t: [1, 3, 5, 7], only: u => u.free, s: s => 0.55 * L(s.wall) + 0.45 * L(s.dmg) },
}
const L = x => Math.log2(Math.max(1, x))

// "DEF + 20%" também aparece com espaço. O nível 10 junta críticos, esquiva e redução de dano.
export const linkFx = d => { const n = re => +(d.match(re)?.[1] ?? 0); return { atk: n(/ATK(?:(?:,| &) DEF)?(?: & chance[^+]*)? ?\+ ?(\d+)%/), def: n(/DEF(?: & chance[^+]*)? ?\+ ?(\d+)%/), ki: n(/Ki ?\+ ?(\d+)/), crit: n(/critical hit ?\+ ?(\d+)%/), dodge: n(/evad[^+]*\+ ?(\d+)%/), dr: n(/(?:reduces damage received by|damage reduction rate \+) ?(\d+)%/i) } }
export function sharedLinks(a, b, names) {
  const ids = a.links.filter(i => b.links.includes(i)), sum = { atk: 0, def: 0, ki: 0, crit: 0, dodge: 0, dr: 0, ids }
  for (const i of ids) { const f = linkFx(names.links.get(i)?.[1] ?? ''); for (const k in f) sum[k] += f[k] }
  return sum
}

export function averages(u, mode, team, lead, link, support) {
  const states = mode.t.map(t => { const s = at(u, t, team, lead, link, support); s.wall = (s.def + s.pre) / 2 / Math.max(0.1, 1 - s.dr / 100) * (s.guard >= 60 ? 1.6 : 1); return s })
  return { states, score: states.reduce((a, s) => a + mode.s(s), 0) / states.length }
}

// need: [{ cats:[nomes], names:[nomes], n }] obriga a ter n cartas que cumpram; only: todas têm de cumprir.
const meets = (u, r) => r.ids?.includes(u.id) || (r.eza && u.own.form !== 'base') || (r.low && u.r !== 'LR') || (r.both ? r.types.includes(u.ty) && (!r.cls.length || r.cls.includes(u.cl)) : loose(u, r))
const loose = (u, r) => r.cats.some(c => u.catNames.includes(c)) || r.names.some(n => u.name.includes(n)) || r.types.includes(u.ty) || r.cls.includes(u.cl)

export function build(units, modeKey, names, { enemy, need = [], star } = {}) {
  const mode = MODES[modeKey]
  // star: a carta que tem de estar na equipa, com um líder que a reforce.
  if (star && mode.only && !mode.only(star)) return { error: 'Esta carta não serve para esta opção.' }
  if (star) need = [...need, { cats: [], names: [], types: [], cls: [], ids: [star.id], n: 1 }]
  let pool = units.filter(u => !mode.only || mode.only(u))
  const strict = need.filter(r => r.n >= 6)
  for (const r of strict) pool = pool.filter(u => meets(u, r))
  if (pool.length < 6) return { error: `Só tens ${pool.length} carta${pool.length === 1 ? '' : 's'} que servem para esta opção. São precisas 6.` }
  const type = u => enemy ? (ADV[u.ty] === enemy.ty ? 0.75 : ADV[enemy.ty] === u.ty ? -0.75 : 0) : 0
  const solo = new Map(pool.map(u => [u, averages(u, mode).score + type(u)]))
  // shortcut: só as 150 melhores para esta opção, mais as que cumprem o pedido; subir se faltarem cartas de nicho.
  if (pool.length > 150) { pool.sort((a, b) => solo.get(b) - solo.get(a)); pool = pool.filter((u, i) => i < 150 || u === star || (i < 400 && need.some(r => meets(u, r)))) }
  // Todos os líderes são avaliados pelo que dão às 6 melhores cartas que reforçam; só os melhores seguem para a montagem completa.
  const leads = pool.filter(l => !star || l === star || (l.same !== star.same && boost(l.leader, star).def > 0)).map(l => {
    const gain = pool.filter(u => u.same !== l.same).map(u => { const b = boost(l.leader, u); return solo.get(u) + 2.2 * Math.log2((1 + b.atk / 50) * (1 + b.def / 50)) / 2 }).sort((a, b) => b - a).slice(0, 5)
    return { l, v: gain.reduce((a, b) => a + b, 0) + solo.get(l) }
  }).sort((a, b) => b.v - a.v).slice(0, 8).map(x => x.l)
  let best = null
  for (const l of leads) {
    const lead = u => { const b = boost(l.leader, u); return { hp: b.hp * 2, atk: b.atk * 2, def: b.def * 2 } }
    const cache = new Map(pool.map(u => [u, averages(u, mode, null, lead(u)).score + type(u)]))
    const cand = pool.filter(u => u.same !== l.same).sort((a, b) => cache.get(b) - cache.get(a))
    const value = team => {
      let v = 0
      for (const u of team) v += averages(u, mode, team, lead(u)).score + type(u)
      const partner = team.map(u => Math.max(...team.filter(x => x !== u).map(x => { const k = sharedLinks(u, x, names); return k.ki * 0.25 + (k.atk + k.def) / 80 })))
      v += partner.reduce((a, b) => a + b, 0) * (mode.link ?? 1) * 0.5
      for (const r of need) v -= 100 * Math.max(0, r.n - team.filter(u => meets(u, r)).length)
      return v
    }
    const team = [l], free = u => !team.some(x => x.same === u.same)
    for (const r of need) for (const u of cand) if (team.length < 6 && team.filter(x => meets(x, r)).length < r.n && meets(u, r) && free(u)) team.push(u)
    for (const u of cand) if (team.length < 6 && free(u)) team.push(u)
    if (team.length < 6) continue
    let v = value(team)
    const short = cand.slice(0, 30)
    for (let round = 0, changed = true; changed && round < 3; round++) {
      changed = false
      for (let i = 1; i < 6; i++) {
        for (const u of short) {
          if (team.some((x, j) => j !== i && x.same === u.same)) continue
          const next = team.with(i, u), nv = value(next)
          if (nv > v + 1e-6) { team.splice(0, 6, ...next); v = nv; changed = true }
        }
      }
    }
    if (!best || v > best.v) best = { v, team: [...team], lead }
  }
  if (!best) return { error: 'As tuas cartas não chegam para uma equipa sem personagens repetidas.' }
  return finish(best, modeKey, names, enemy, need)
}

function finish(best, modeKey, names, enemy, need) {
  const missing = need.filter(r => best.team.filter(u => meets(u, r)).length < r.n)
  return { mode: modeKey, leader: best.team[0], friend: best.friend ?? best.team[0], team: best.team, missing, ...rotation(best, MODES[modeKey], names, enemy) }
}

// Com links a nível 10 (names.low existe), a mesma equipa e os mesmos pares que se escolheriam a nível 1. Experimentá-los também garante que o nível 10 nunca dá pior.
const lift = (r, names, enemy) => r.error ? r : { ...r, ...rotation({ team: r.team, lead: r.leadOf, friend: r.friend }, MODES[r.mode] ?? MODES.win, names, enemy, r.pairs) }

function rotation({ team, lead, friend = team[0] }, mode, names, enemy, fixed) {
  const all = [...team, friend], pairs = []
  for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) if (all[i].same !== all[j].same) { const k = sharedLinks(all[i], all[j], names); pairs.push({ i, j, k, v: k.ki * 2 + (k.atk + k.def) / 10 + averages(all[i], mode, team, lead(all[i])).score + averages(all[j], mode, team, lead(all[j])).score }) }
  let best = fixed && { a: pairs.find(p => p.i === fixed[0] && p.j === fixed[1]), b: pairs.find(p => p.i === fixed[2] && p.j === fixed[3]) }
  if (!best) for (const a of pairs) for (const b of pairs) if (new Set([a.i, a.j, b.i, b.j]).size === 4 && (!best || a.v + b.v > best.v)) best = { v: a.v + b.v, a, b }
  const used = [best.a.i, best.a.j, best.b.i, best.b.j]
  const info = (u, link) => { const s = averages(u, mode, team, lead(u), link).states; return { u, s, first: at(u, 1, team, lead(u), link), fifth: at(u, 5, team, lead(u), link) } }
  const order = p => [info(all[p.i], p.k), info(all[p.j], p.k)].sort((x, y) => tank(y) - tank(x))
  const tank = x => x.first.def / Math.max(0.1, 1 - x.first.dr / 100)
  const rot = [order(best.a), order(best.b)], links = [best.a.k.ids, best.b.k.ids], float = all.filter((_, i) => !used.includes(i)).map(u => info(u, { atk: 0, def: 0, ki: 0 }))
  const hp = all.reduce((a, u) => a + u.hp0 * (1 + lead(u).hp / 100), 0)
  const turnDmg = r => r.reduce((a, x) => a + Math.max(...x.s.map(s => s.peak)), 0) * 1.4
  const burst = Math.max(...rot.map(turnDmg)) * (1 - (enemy?.dr ?? 0) / 100)
  return { leadOf: lead, pairs: used, linkFx: [best.a.k, best.b.k], rot, links, float, hp, burst, kills: enemy ? burst / enemy.hp : null, danger: enemy ? [...rot.flat(), ...float].map(x => ({ u: x.u, normal: taken(x.fifth, x.u, enemy), sup: taken(early(x.fifth), x.u, enemy, superMult(enemy)) })) : [] }
}

// Pedidos de uma missão ou fase, tirados do texto em inglês. O amigo nunca conta, tal como no jogo.
export function requirements(text, names, ids = []) {
  const out = [], add = (r, n) => out.push({ cats: [], names: [], types: [], cls: [], ids: [], eza: false, n: Math.min(6, n), text, ...r })
  if (!/on your team|with (?:a team|\d|at least)|team (?:that|of)|need to have/i.test(text)) return out
  const five = text.match(/all (?:five|5) (Super |Extreme )?Types|characters of 5 Types/i) ?? (TYPES.every(t => text.includes(`${t} Type`)) ? text.match(/(Super |Extreme )?AGL Type/) : null)
  if (five) for (const t of TYPES) add({ types: [t], cls: five[1] ? [five[1].trim()] : [], both: true }, 1)
  for (const m of text.matchAll(/(?:(\d+)(?: or more)? )?((?:"[^"]+"(?:, or |, | or | and\/or )?)+) Category/g)) add({ cats: quoted(m[2]).filter(c => names.catSet.has(c)) }, +m[1] || (/only|all (?:characters|members)/i.test(text) ? 6 : 1))
  for (const m of text.matchAll(/(\d+)(?: or more)? (Super|Extreme) Class/g)) add({ cls: [m[2]] }, +m[1])
  if (!five) for (const m of text.matchAll(/(\d+)(?: or more)? (Super |Extreme )?(AGL|TEQ|INT|STR|PHY) Type/g)) add({ types: [m[3]], cls: m[2] ? [m[2].trim()] : [], both: true }, +m[1])
  const eza = text.match(/(\d+|an)(?: or more)? Extreme Z-Awakened/)
  if (eza) add({ eza: true }, +eza[1] || 1)
  if (/UR or lower characters/.test(text)) add({ low: true }, 6)
  if (ids.length && !out.length) add({ ids }, 1)
  return out.filter(r => r.cats.length || r.types.length || r.cls.length || r.ids.length || r.eza || r.low)
}

// Cartas proibidas numa fase: "... are not allowed ...: - [Título] Nome - [Título] Nome"
export const banned = text => /characters are not allowed/i.test(text) ? new Set([...text.matchAll(/- \[(.+?)\] /g)].map(m => m[1])) : null

// Memories por utilidade para a equipa e para a opção escolhida.
export function memories(list, team, modeKey, names, { ban = false } = {}) {
  if (ban) return []
  const want = { bal: ['ATK', 'DEF'], dr: ['Damage reduction', 'reduces damage', 'DEF'], def: ['DEF', 'Damage reduction'], def5: ['DEF', 'Damage reduction'], long: ['DEF', 'ATK'], one: ['ATK', 'critical'], atk: ['ATK', 'critical'], dodge: ['evad', 'DEF'], heal: ['HP', 'DEF'], ctrl: ['stun', 'seal', 'enem', 'DEF'], link: ['Ki', 'ATK'], free: ['ATK', 'DEF'], win: ['DEF', 'ATK'] }[modeKey]
  return list.map(m => {
    const cats = quoted(m.d).filter(q => names.catSet.has(q)), types = TYPES.filter(t => new RegExp(`\\b${t}\\b`).test(m.d)), cls = ['Super', 'Extreme'].filter(c => m.d.includes(`${c} Class`))
    const share = cats.length || types.length || cls.length ? team.filter(u => meets(u, { cats, names: [], types, cls })).length / team.length : 1
    const kinds = want.reduce((a, k, i) => a + (new RegExp(k, 'i').test(m.d) ? 2 - i * 0.6 : 0), 0)
    const pct = Math.min(3, +(m.d.match(/\+(\d+)%/)?.[1] ?? 1) / 10)
    return { m, share, v: /bonus rewards|Rank EXP|Zeni/i.test(m.d) ? 0 : kinds * share * share * (1 + pct) * (m.all ? 1.4 : 1) }
  }).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 3)
}

// Combate estimado: rotações A e B alternadas, um flutuante no 3.º lugar, fases do evento por ordem.
// shortcut: sem esferas, itens nem mecânicas especiais do boss; rever se as previsões falharem contra combates reais.
export function simulate(res, phases, limit = Math.max(30, phases.length * 3)) {
  const max = res.hp, log = [], lead = new Map(), foes = phases.map(e => ({ ...e, left: e.hp, dr: enemyDr(e) }))
  for (const x of [...res.rot.flat(), ...res.float]) lead.set(x.u, x)
  let hp = max, low = max, p = 0, t = 0, worst = 0
  while (p < foes.length && hp > 0 && t < limit) {
    t++
    const r = (t - 1) % 2, line = [...res.rot[r], res.float[Math.floor((t - 1) / 2) % res.float.length]]
    const link = sharedLinksOf(res, r), st = line.map((x, i) => at(x.u, t, res.team, res.leadOf(x.u), i < 2 ? link : undefined))
    const help = { atk: 0, def: 0, dr: 0 }
    st.forEach(s => { help.atk += s.team.atk / 2; help.def += s.team.def / 2; help.dr += s.team.dr / 2 })
    const now = line.map((x, i) => at(x.u, t, res.team, res.leadOf(x.u), i < 2 ? link : undefined, help)), foe = foes[p], hits = Math.max(2, Math.min(9, foe.hits ?? 4))
    // O 1.º lugar leva metade dos ataques e o super; os outros dividem o resto.
    const share = [0.5, 0.3, 0.2], sup = superMult(foe), supers = Math.min(hits - 1, foe.sup || 1)
    let hurt = 0
    now.forEach((s, i) => {
      const miss = 1 - s.dodge / 100, u = line[i].u, before = early(s), first = taken(before, u, foe, sup) * miss
      // Metade dos golpes chega antes de a carta atacar e metade depois.
      const normal = (taken(s, u, foe) + taken(before, u, foe)) / 2, big = (first + taken(s, u, foe, sup) * miss) / 2
      hurt += normal * (hits - supers) * share[i] * miss + big * (i === 0 ? 1 : (supers - 1) * share[i] / 0.5)
      worst = Math.max(worst, first)
    })
    let dealt = 0
    now.forEach((s, i) => { dealt += given(s, line[i].u, foe, foe.dr) })
    hp = Math.min(max, hp - hurt + max * Math.max(0, ...now.map(s => s.heal)) / 100 * 0.5)
    low = Math.min(low, hp)
    log.push({ t, phase: p + 1, foe: foe.n, line: line.map(x => x.u.id), hurt, dealt, hp: Math.max(0, hp) / max })
    foe.left -= dealt
    if (foe.left <= 0) p++
  }
  // Quem perde também se compara: conta o dano feito ao inimigo atual e quanto tempo a equipa aguentou.
  const near = p < foes.length ? 0.45 * (1 - Math.max(0, foes[p].left) / foes[p].hp) + 0.45 * (1 - 1 / (t + 1 / (1 + Math.max(0, -hp) / max))) : 0
  const won = p >= foes.length && hp > 0, margin = Math.max(0, low) / max
  return { won, turns: t, phase: Math.min(p + 1, foes.length), phases: foes.length, margin, worst, log, verdict: won ? (margin >= 0.35 ? 'passa' : 'arriscado') : 'falha', why: won ? null : hp <= 0 ? 'defesa' : 'dano', rank: won ? 2 + margin : (p + near) / foes.length }
}
// Confirmado na fonte: ATK 1 400 000 com multiplicador 150 dá um super de 3 500 000.
export const superMult = e => 1 + (e.sa || 150) / 100
export const enemyDr = e => Math.min(95, Math.max(0, ...(e.sk ?? []).filter(s => /damage reduction/i.test(s[1])).map(s => +s[2] || +(s[3]?.match(/(\d+)%/)?.[1] ?? 0))))
const sharedLinksOf = (res, r) => res.linkFx[r]

// Todas as opções para um evento, as que passam primeiro.
export function options(units, names, { phases = [], need = [], ...rest } = {}) {
  const hard = phases.length ? [...phases].sort((a, b) => b.atk - a.atk)[0] : null, enemy = hard && { ...hard, dr: enemyDr(hard) }
  const one = (k, low) => { const n = low ? names.low : names, r0 = build(units, k, n, { ...rest, need, enemy }), r = low ? lift(r0, names, enemy) : r0; return { ...r, mode: k, sim: !r.error && phases.length ? simulate(r, phases) : null } }
  const all = Object.keys(MODES).filter(k => k !== 'win').map(k => { const r = one(k); if (!names.low || !r.sim) return r; const l = one(k, true); return l.sim.rank > r.sim.rank && l.missing.length <= r.missing.length ? l : r })
  if (!phases.length) return all
  const order = (a, b) => (b.sim?.rank ?? -1) - (a.sim?.rank ?? -1), good = all.filter(r => r.sim)
  if (good.length) {
    // As melhores equipas ficam com os pares que resultam melhor no combate, e não só com os que têm mais links.
    for (const r of good.sort(order).slice(0, 4)) Object.assign(r, pairUp(r, names, phases))
    all.push(pairUp(improve(good.sort(order), units, names, phases, need, enemy), names, phases))
  }
  return all.sort((a, b) => order(a, b) || (b.mode === 'win') - (a.mode === 'win'))
}

// Parte das duas melhores equipas e troca cartas enquanto o combate estimado melhorar.
// Com a equipa escolhida, experimenta os pares possíveis e fica com o que corre melhor no combate estimado.
function pairUp(res, names, phases) {
  const all = [...res.team, res.friend], value = r => r.sim.rank - (r.sim.won ? r.sim.turns / 200 : 0), ok = (i, j) => all[i].same !== all[j].same
  let top = res
  for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) if (ok(a, b)) for (let c = 0; c < 7; c++) for (let d = c + 1; d < 7; d++) {
    if (!ok(c, d) || [a, b].includes(c) || [a, b].includes(d)) continue
    const r = { ...res, ...rotation({ team: res.team, lead: res.leadOf, friend: res.friend }, MODES[res.mode] ?? MODES.win, names, null, [a, b, c, d]) }
    r.sim = simulate(r, phases)
    if (value(r) > value(top) + 1e-6) top = r
  }
  if (top !== res && res.danger.length) { const enemy = phases.reduce((a, b) => b.atk > a.atk ? b : a); top.danger = [...top.rot.flat(), ...top.float].map(x => ({ u: x.u, normal: taken(x.fifth, x.u, enemy), sup: taken(early(x.fifth), x.u, enemy, superMult(enemy)) })) }
  return { ...top, kills: res.kills }
}

function improve(start, units, names, phases, need, enemy) {
  const key = r => r.sim.rank - (r.sim.won ? r.sim.turns / 200 : 0) - r.missing.length * 10
  const pool = [...new Set(start.flatMap(r => r.team))].slice(0, 30)
  let top = null
  for (const first of start.slice(0, 2)) {
    let cur = { ...first }
    for (let round = 0, changed = true; changed && round < 2; round++) {
      changed = false
      for (let i = 1; i < 6; i++) for (const u of pool) {
        if (cur.team.some((x, j) => j !== i && x.same === u.same) || cur.team[i] === u) continue
        const r = finish({ team: cur.team.with(i, u), lead: cur.leadOf }, 'win', names, enemy, need)
        r.sim = simulate(r, phases)
        if (key(r) > key(cur) + 1e-6) { cur = r; changed = true }
      }
    }
    if (!top || key(cur) > key(top)) top = cur
  }
  return { ...top, mode: 'win' }
}

// ---- potencial e skill orbs ----
// Pontos por regra, a partir da passiva e do super ataque. shortcut: não simula cada caminho; trocar por simulação se as escolhas falharem na prática.
export function potential(u) {
  // "Recebido ou esquivado" tanto faz, por isso não pesa para nenhum lado.
  const s = at(u, 5), pd = (u.f.pd ?? '').toLowerCase().replace(/\*[^*\n]*receiv[^*\n]*(?:evad)[^*\n]*\*/g, ''), sc = { add: 50, crit: 48, dodge: 20 }, why = []
  const rule = (ok, k, n, text) => { if (ok) { sc[k] += n; why.push([k, n, text]) } }
  const stacks = u.sa.turns >= 3 && (u.sa.atk || u.sa.def)
  rule(stacks, 'add', 30, 'cada super ataque acumula ATK ou DEF durante vários turnos')
  rule(!stacks && u.sa.def, 'add', 8, 'cada super ataque sobe a DEF no próprio turno')
  rule(/(?:for every|per|with each|for each) (?:super )?attack (?:performed|launched)|(?:super )?attacks? performed/.test(pd), 'add', 15, 'a passiva cresce com os ataques que faz')
  rule(s.extra >= 100, 'crit', 12, 'já lança ataques adicionais, e o crítico aumenta todos eles')
  rule(s.crit >= 70, 'crit', -40, 'a passiva já lhe dá quase sempre crítico')
  rule(s.crit >= 30 && s.crit < 70, 'crit', 6, 'soma-se à hipótese de crítico da passiva')
  rule(/critical hit(?:s)? (?:performed|landed)|perform(?:s|ing)? a critical hit in battle/.test(pd), 'crit', 15, 'a passiva cresce com os críticos')
  rule(/effective against all types/.test(pd), 'crit', -10, 'os ataques já são eficazes contra todos os tipos')
  rule(/attacks? evaded|evad(?:es|ing) (?:an |the |enem)[^\n]*\*|after evading/.test(pd), 'dodge', 35, 'a passiva ganha efeitos quando esquiva')
  rule(s.dodge >= 30 && s.dodge < 80, 'dodge', 18, 'soma-se à esquiva da passiva')
  rule(s.dodge >= 80, 'dodge', -20, 'a passiva já lhe dá quase sempre esquiva')
  rule(/attacks? received|receiv(?:es|ing) an attack|when attacked/.test(pd), 'dodge', -30, 'a passiva ganha força ao ser atingida, e esquivar atrasa isso')
  const order = Object.keys(sc).sort((a, b) => sc[b] - sc[a])
  const wall = s.dr >= 30 || s.guard >= 60 || (u.sa.def && stacks)
  // Só explica o que levou a esta ordem: razões a favor do 1.º e contra os outros.
  return { order, why: why.filter(([k, n]) => k === order[0] ? n > 0 : n < 0).map(w => w[2]), stat: wall || order[0] === 'dodge' ? 'DEF' : 'ATK' }
}

// ---- box inteira contra todos os combates ----
// Equipa já escolhida (o 1.º é o líder), com qualquer amigo. Sem amigo, conta com um igual ao líder.
export function compose(team, names, friend = team[0]) {
  const lead = u => { const a = boost(team[0].leader, u), b = boost(friend.leader, u); return { hp: a.hp + b.hp, atk: a.atk + b.atk, def: a.def + b.def } }
  return finish({ team, lead, friend }, 'win', names, null, [])
}

// Cartas que podem ocupar o lugar i sem estragar o combate: a equipa continua a passar, ou pelo menos não piora se já não passava.
// Sem inimigos conhecidos não há previsão, e vêm as que melhor servem o estilo da equipa.
// shortcut: testa as 150 melhores para o estilo; subir se faltarem cartas de nicho.
export function swaps(res, i, units, names, { phases = [], need = [] } = {}, n = 8) {
  const lead = l => u => { const a = boost(l.leader, u), b = boost(res.friend.leader, u); return { hp: a.hp + b.hp, atk: a.atk + b.atk, def: a.def + b.def } }
  const hard = phases.length ? [...phases].sort((a, b) => b.atk - a.atk)[0] : null, enemy = hard && { ...hard, dr: enemyDr(hard) }, mode = MODES[res.mode]
  return units.filter(u => u.id !== res.team[i].id && !res.team.some((x, j) => j !== i && x.same === u.same) && (!mode.only || mode.only(u)))
    .map(u => ({ u, v: averages(u, mode, res.team, lead(i ? res.team[0] : u)(u)).score })).sort((a, b) => b.v - a.v).slice(0, 150)
    .map(({ u, v }) => { const team = res.team.with(i, u), r = finish({ team, lead: lead(team[0]), friend: res.friend }, res.mode, names, enemy, need); return { ...r, u, v, sim: phases.length ? simulate(r, phases) : null } })
    .filter(r => r.missing.length <= res.missing.length && (!r.sim || (res.sim.verdict === 'passa' ? r.sim.verdict === 'passa' : r.sim.rank >= res.sim.rank)))
    .sort((a, b) => (b.sim?.rank ?? 0) - (a.sim?.rank ?? 0) || b.v - a.v).slice(0, n)
}

// shortcut: 4 estilos × 5 tipos de inimigo e sem afinar para cada boss; a página do evento afina e pode encontrar melhor.
export function squads(units, names, need = []) {
  const out = new Map()
  for (const mode of ['bal', 'def', 'atk', 'link']) for (const ty of TYPES) {
    const r = build(units, mode, names, { need, enemy: { ty, hp: 1, atk: 0, def: 0 } })
    if (!r.error && !r.missing.length) out.set(r.team.map(u => u.id).join(), r)
    if (names.low) { const l = build(units, mode, names.low, { need, enemy: { ty, hp: 1, atk: 0, def: 0 } }); if (!l.error && !l.missing.length) out.set('1:' + l.team.map(u => u.id).join(), lift(l, names, null)) }
  }
  return [...out.values()]
}
export const judge = (teams, phases) => teams.reduce((top, r) => { const sim = simulate(r, phases); return !top || sim.rank > top.sim.rank ? { r, sim } : top }, null)

// miss: equipas de hoje que falham, com os combates de cada uma, para gifts().
// fights: [{ key, phases, need, ban }]. Devolve o veredito de cada combate com as cartas prontas e o que compensa completar.
export function plan(ready, full, fights, names, say = () => {}) {
  const groups = Map.groupBy(fights, f => JSON.stringify([f.need, f.ban])), now = {}, use = {}, open = [], miss = new Map()
  let n = 0
  for (const fs of groups.values()) {
    const { need, ban } = fs[0], ok = u => !ban.includes(u.title)
    const a = squads(ready.filter(ok), names, need); say(++n / (groups.size * 2))
    const b = squads(full.filter(ok), names, need); say(++n / (groups.size * 2))
    for (const f of fs) {
      const x = judge(a, f.phases), y = x?.sim.verdict === 'passa' ? null : judge(b, f.phases)
      now[f.key] = [x?.sim.verdict ?? 'falha', y?.sim.verdict ?? x?.sim.verdict ?? 'falha']
      if (x?.sim.verdict === 'passa') x.r.team.forEach(u => { use[u.id] = (use[u.id] ?? 0) + 1 })
      if (x && x.sim.verdict !== 'passa') { const k = x.r.team.map(u => u.id).join() + JSON.stringify([need, ban]); (miss.get(k) ?? miss.set(k, { team: x.r.team, need, ban, fs: [] }).get(k)).fs.push(f) }
    }
    const left = fs.filter(f => now[f.key][0] !== 'passa' && now[f.key][1] === 'passa')
    if (left.length) for (const r of b) { const wins = left.filter(f => simulate(r, f.phases).verdict === 'passa'); if (wins.length) open.push({ team: r.team, wins }) }
  }
  const done = new Set(), won = new Set(), steps = [], lack = team => team.filter(u => u.own.todo && !done.has(u.id))
  while (steps.length < 12) {
    const worth = o => o.wins.filter(f => !won.has(f.key)).length / Math.max(1, lack(o.team).length)
    let best = open.toSorted((a, b) => worth(b) - worth(a))[0]
    if (!best || !worth(best)) break
    // Troca as cartas por completar por outras prontas, enquanto compensar.
    const spare = full.filter(u => (!u.own.todo || done.has(u.id)) && !best.team.includes(u)).map(u => [averages(u, MODES.bal).score, u]).sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1])
    for (const u of lack(best.team).filter(u => u !== best.team[0])) {
      const i = best.team.indexOf(u), sample = best.wins.filter(f => !won.has(f.key)).slice(0, 40)
      let top = null
      for (const x of spare) {
        if (sample.some(f => f.ban.includes(x.title)) || best.team.some((y, j) => j !== i && y.same === x.same)) continue
        const team = best.team.with(i, x), r = compose(team, names)
        if (sample[0].need.some(q => team.filter(y => meets(y, q)).length < q.n)) continue
        const keep = sample.filter(f => simulate(r, f.phases).verdict === 'passa').length / sample.length
        if (!top || keep > top.keep) top = { keep, team, r }
      }
      const miss = lack(best.team).length
      if (top && miss > 1 && top.keep / (miss - 1) > 1 / miss) best = { team: top.team, wins: best.wins.filter(f => simulate(top.r, f.phases).verdict === 'passa') }
    }
    const cards = lack(best.team), wins = best.wins.filter(f => !won.has(f.key))
    if (!wins.length) break
    cards.forEach(u => done.add(u.id)); wins.forEach(f => won.add(f.key))
    // Com as mesmas cartas completas, outras equipas podem passar mais combates.
    for (const o of open) if (!lack(o.team).length) o.wins.forEach(f => { if (!won.has(f.key)) { won.add(f.key); wins.push(f) } })
    steps.push({ cards: cards.map(u => u.id), team: best.team.map(u => u.id), wins: wins.map(f => f.key) })
  }
  return { now, use, steps, miss: [...miss.values()] }
}

// Cartas grátis que o utilizador não tem (units) e que, sozinhas, fazem passar combates que hoje falham: { id, wins, team, only }.
// only: quantos desses os passos da própria box não resolvem. Abaixo de 5 não conta como ajuda: quase qualquer carta os dá.
// shortcut: troca só o líder ou as 3 cartas mais fracas de cada equipa; testar as 6 se faltarem cartas de nicho.
export function gifts(miss, units, steps, names) {
  const help = new Map(), won = new Set(steps.flatMap(s => s.wins)), score = u => averages(u, MODES.bal).score
  for (const { team, need, ban, fs } of miss) {
    const slots = [0, ...team.map((u, i) => [score(u), i]).slice(1).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1])]
    for (const u of units) for (const i of slots) {
      if (ban.includes(u.title) || team.some((x, j) => j !== i && x.same === u.same)) continue
      const t = team.with(i, u)
      if (need.some(q => t.filter(y => meets(y, q)).length < q.n)) continue
      const c = compose(t, names), wins = fs.filter(f => simulate(c, f.phases).verdict === 'passa')
      if (!wins.length) continue
      const h = help.get(u.id) ?? help.set(u.id, { keys: new Set(), top: 0 }).get(u.id)
      wins.forEach(f => h.keys.add(f.key))
      if (wins.length > h.top) { h.top = wins.length; h.team = t.map(y => y.id) }
    }
  }
  return [...help].filter(([, h]) => h.keys.size > 4).map(([id, h]) => ({ id, wins: [...h.keys], team: h.team, only: [...h.keys].filter(k => !won.has(k)).length })).sort((a, b) => b.wins.length - a.wins.length)
}

// Missões com prazo: { id, block, phases, need, ban, limit, loose, deal }. tasks: veredito de cada uma e, se só passar com cartas por completar, quais.
// sets: por fase (block), as equipas que cumprem várias missões na mesma partida.
export function chores(ready, full, list, names) {
  const cache = new Map(), tasks = {}, sets = {}
  const teams = (who, need, ban) => { const k = JSON.stringify([who === ready, need, ban]); if (!cache.has(k)) cache.set(k, squads(who.filter(u => !ban.includes(u.title)), names, need)); return cache.get(k) }
  const run = (who, need, m, limit) => teams(who, need, m.ban).map(r => ({ r, sim: simulate(r, m.phases) })).map(x => ({ ...x, ok: x.sim.verdict === 'passa' && x.sim.turns <= limit })).sort((a, b) => b.ok - a.ok || b.sim.rank - a.sim.rank)
  for (const m of list) {
    // O simulador diz se se ganha a fase, não o dano de um só ataque.
    if (m.deal) { tasks[m.id] = ['sem', []]; continue }
    const limit = m.limit || Infinity, top = run(ready, m.need, m, limit)[0]
    if (top?.ok) { tasks[m.id] = ['passa', []]; continue }
    // Das equipas que passam com tudo completo, a que pede menos cartas novas, trocando as que der por outras prontas.
    const todo = t => t.filter(u => u.own.todo)
    let best = run(full, m.need, m, limit).filter(x => x.ok).sort((a, b) => todo(a.r.team).length - todo(b.r.team).length)[0]?.r
    if (best) {
      best = { ...best, sim: simulate(best, m.phases) }
      for (const u of todo(best.team)) { const y = swaps(best, best.team.indexOf(u), ready.filter(z => !m.ban.includes(z.title)), names, m).find(z => z.sim.turns <= limit); if (y) best = y }
    }
    tasks[m.id] = [m.loose ? 'sem' : !top ? 'cartas' : top.sim.won && top.sim.turns <= limit ? 'arriscado' : 'falha', best ? todo(best.team).map(u => u.id) : []]
  }
  for (const [block, ms] of Map.groupBy(list.filter(m => tasks[m.id][0] === 'passa'), m => m.block)) {
    sets[block] = []
    for (let left = ms; left.length;) {
      // Começa pela que mais pede e junta as outras enquanto a mesma equipa as cumprir.
      let got = [], need = [], limit = Infinity, win = null
      for (const m of left.toSorted((a, b) => b.need.length - a.need.length)) {
        const all = [...need, ...m.need], lim = Math.min(limit, m.limit || Infinity), x = run(ready, all, m, lim)[0]
        if (x?.ok) { got.push(m); need = all; limit = lim; win = x }
      }
      if (!win) break
      sets[block].push({ ids: got.map(m => m.id), team: win.r.team.map(u => u.id), turns: win.sim.turns, margin: win.sim.margin })
      left = left.filter(m => !got.includes(m))
    }
  }
  return { tasks, sets }
}

// Equipa para subir os links: { team, lit } com as 6 cartas (rotação A, rotação B, 2 flutuantes) e os links de cada uma que acendem com as vizinhas.
// use: quanto cada carta entra nas equipas que passam; essas contam mais. Com menos de 6 cartas diferentes devolve null.
const NEAR = [[1, 4, 5], [0, 4, 5], [3, 4, 5], [2, 4, 5], [0, 1, 2, 3], [0, 1, 2, 3]]
export function training(cards, use = {}) {
  if (new Set(cards.map(c => c.same)).size < 6) return null
  const top = Math.max(1, ...cards.map(c => use[c.id] ?? 0)), lit = (t, i) => t[i].links.filter(l => NEAR[i].some(j => t[j]?.links.includes(l))).length
  const score = t => t.reduce((a, c, i) => a + lit(t, i) * (1 + (use[c.id] ?? 0) / top / 2), 0)
  const best = (t, i) => { let win = null; for (const c of cards) { if (t.some((x, j) => j !== i && x.same === c.same)) continue; const n = [...t]; n[i] = c; const v = score(n); if (!win || v > win.v) win = { v, n } } return win }
  let team = [cards.reduce((a, c) => (use[c.id] ?? 0) > (use[a.id] ?? 0) ? c : a)]
  for (let i = 1; i < 6; i++) team = best(team, i).n
  for (let v = score(team), go = true; go;) { go = false; for (let i = 0; i < 6; i++) { const b = best(team, i); if (b.v > v + 1e-9) { team = b.n; v = b.v; go = true } } }
  return { team, lit: team.map((_, i) => lit(team, i)) }
}

// Os melhores líderes amigos para uma equipa, entre todas as cartas do jogo.
export function friends(team, pool, phases, names, n = 3) {
  const gain = f => team.reduce((a, u) => { const b = boost(f.leader, u); return a + Math.log2((1 + (200 + b.atk) / 100) * (1 + (200 + b.def) / 100) * (1 + (200 + b.hp) / 100)) }, 0) + averages(f, MODES.bal).score / 6
  const few = pool.map(f => [gain(f), f]).sort((a, b) => b[0] - a[0]).slice(0, phases.length ? 40 : n)
  return few.map(([, f]) => { const r = compose(team, names, f); return { f, r, sim: phases.length ? simulate(r, phases) : null } }).sort((a, b) => (b.sim?.rank ?? 0) - (a.sim?.rank ?? 0)).slice(0, n)
}

// Com 5 ou mais resultados registados, acerta a força dos inimigos para as previsões baterem com o que aconteceu.
export const harder = (phases, k) => k === 1 ? phases : phases.map(e => ({ ...e, atk: e.atk * k }))
export function calibrate(games) {
  if (games.length < 5) return 1
  const hit = k => games.filter(g => simulate(g.res, harder(g.phases, k)).won === g.won).length
  return [1, 0.9, 1.1, 0.8, 1.2, 0.7, 1.35, 0.6, 1.5].reduce((best, k) => hit(k) > hit(best) ? k : best)
}

// ---- Ultimate Clash ----
// Inimigos da edição prontos a simular. A página não dá a DEF: conto com uma igual ao ATK, acima do normal nos outros eventos.
export const clashFoes = l => l.map(e => ({ n: e.n, ty: e.ty, cl: e.cl, hp: e.hp, atk: e.atk, def: e.atk, sa: e.sup ? (e.sup / e.atk - 1) * 100 : 0, sk: [] }))

// Equipa de 7 cartas da box para um inimigo: 6 mais o sublíder, que faz de amigo e também dá a sua líder.
export function clashTeam(units, names, foe) {
  let best = null
  const list = options(units, names, { phases: [foe] }).filter(r => !r.error)
  for (const r of list.slice(0, 3)) {
    const subs = units.filter(u => !r.team.some(x => x.same === u.same))
      .map(u => ({ u, v: r.team.reduce((a, x) => { const b = boost(u.leader, x); return a + b.atk + b.def }, 0) + 60 * averages(u, MODES.bal, null, (x => { const b = boost(r.leader.leader, x); return { hp: b.hp, atk: b.atk, def: b.def } })(u)).score }))
      .sort((a, b) => b.v - a.v).slice(0, 10)
    for (const { u } of subs) for (const c of [compose(r.team, names, u), ...(names.low ? [lift(compose(r.team, names.low, u), names, null)] : [])]) { const sim = simulate(c, [foe]); if (!best || sim.rank - sim.turns / 200 > best.sim.rank - best.sim.turns / 200) best = { ...c, sim } }
  }
  return best ? pairUp(best, names, [foe]) : { error: 'As cartas que sobram não chegam para uma equipa de 7.' }
}

// ---- Dokkan Frontier ----
// Dois grupos de 3. O líder de cada grupo (à esquerda) só reforça o seu grupo, e não há amigo.
// shortcut: a fonte não dá HP, ATK nem DEF destes inimigos, por isso escolhe pela força das cartas e pelo tipo; simular quando houver valores.
export function groups(units, names, { rounds = [], need = [], leader } = {}) {
  const foes = rounds.flatMap((r, i) => r.map(e => ({ e, w: i === rounds.length - 1 ? 2 : 1 }))), total = foes.reduce((a, f) => a + f.w, 0) || 1
  const pool = units.filter(u => need.every(r => r.n < 6 || meets(u, r)))
  if (new Set(pool.map(u => u.same)).size < 6) return { error: `Só tens ${pool.length} carta${pool.length === 1 ? '' : 's'} que podem entrar aqui. São precisas 6 personagens diferentes.` }
  const type = u => foes.reduce((a, { e, w }) => a + w * ((ADV[u.ty] === e.ty ? 0.75 : ADV[e.ty] === u.ty ? -0.75 : 0) + (e.cl !== u.cl ? 0.1 : 0)), 0) / total
  const by = l => u => { const b = boost(l.leader, u); return { hp: b.hp, atk: b.atk, def: b.def } }, some = need.filter(r => r.n < 6)
  const solo = new Map(pool.map(u => [u, averages(u, MODES.bal, null, { hp: 0, atk: 0, def: 0 }).score + type(u)])), good = [...pool].sort((a, b) => solo.get(b) - solo.get(a)).slice(0, 90)
  const wanted = [...new Set(some.flatMap(r => [...pool].filter(u => meets(u, r)).sort((a, b) => solo.get(b) - solo.get(a)).slice(0, 5)))], field = [...new Set([...good, ...wanted, ...pool.filter(u => u.id === leader)])]
  const gain = (l, u) => { const b = by(l)(u); return solo.get(u) + 1.1 * Math.log2((1 + b.atk / 100) * (1 + b.def / 100)) }
  const leads = field.map(l => ({ l, v: gain(l, l) + field.filter(u => u.same !== l.same).map(u => gain(l, u)).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0) })).sort((a, b) => b.v - a.v)
  const trios = []
  for (const { l } of leads.filter((x, i) => i < 16 || x.l.id === leader || (i < 50 && wanted.includes(x.l)))) {
    const lead = by(l), score = new Map(field.map(u => [u, averages(u, MODES.bal, null, lead(u)).score + type(u)])), c = field.filter(u => u.same !== l.same).sort((a, b) => score.get(b) - score.get(a)), near = [...new Set([...c.slice(0, 14), ...wanted.filter(u => u.same !== l.same)])]
    const tie = (a, b) => { const k = sharedLinks(a, b, names); return k.ki * 0.25 + (k.atk + k.def) / 80 }
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) if (near[i].same !== near[j].same) {
      const t = [l, near[i], near[j]], links = [tie(t[0], t[1]), tie(t[0], t[2]), tie(t[1], t[2])]
      trios.push({ t, v: t.reduce((a, u) => a + score.get(u), 0) + links.reduce((a, b) => a + b, 0), has: some.map(r => t.filter(u => meets(u, r)).length) })
    }
  }
  trios.sort((a, b) => b.v - a.v)
  const keep = [...new Set([...trios.slice(0, 400), ...some.flatMap((_, k) => trios.filter(x => x.has[k]).slice(0, 80)), ...trios.filter(x => x.t[0].id === leader).slice(0, 60)])]
  let best = null
  for (let i = 0; i < keep.length; i++) for (let j = i + 1; j < keep.length; j++) {
    const a = keep[i], b = keep[j], v = a.v + b.v - 100 * some.reduce((s, r, k) => s + Math.max(0, r.n - a.has[k] - b.has[k]), 0) - (leader && a.t[0].id !== leader && b.t[0].id !== leader ? 100 : 0)
    if ((!best || v > best.v) && !a.t.some(u => b.t.some(y => y.same === u.same))) best = { v, a, b }
  }
  if (!best) return { error: 'As tuas cartas não chegam para dois grupos sem personagens repetidas.' }
  // Entra primeiro o grupo que mais aguenta logo no 1.º turno.
  const wall = ({ t }) => t.reduce((s, u) => { const x = at(u, 1, t, by(t[0])(u)); return s + x.def / Math.max(0.1, 1 - x.dr / 100) }, 0)
  const two = [best.a, best.b].sort((x, y) => wall(y) - wall(x)).map(x => x.t), team = two.flat()
  return { groups: two.map(t => t.map(u => ({ u, s: at(u, 3, t, by(t[0])(u)) }))), team, missing: [...some.filter(r => team.filter(u => meets(u, r)).length < r.n)], noLeader: !!leader && !two.some(t => t[0].id === leader) }
}
