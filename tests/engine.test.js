import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseLeader, boost, parsePassive, requirements, banned, superMult, taken, given, at, unit, build, simulate, forms, potential, linkFx, clashTeam, training } from '../js/engine.js'
import { index, match, linksIn } from '../js/captar.js'
import { mission, leftover } from '../js/missoes.js'
import { parseCard } from '../scripts/fyi.mjs'

const read = n => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'))
const nm = read('names'), names = { cats: new Map(nm.cats), links: new Map(nm.links.map(([i, n, d]) => [i, [n, d]])), catSet: new Set(nm.cats.map(c => c[1])) }

test('líder: bónus base e adicional', () => {
  const l = parseLeader('"Goku\'s Family" or "Storied Figures" Category Ki +3 and HP, ATK & DEF +170%, plus an additional HP, ATK & DEF +30% for characters who also belong to the "Pure Saiyans" Category')
  const c = catNames => ({ catNames, ty: 'STR', cl: 'Super' })
  assert.equal(boost(l, c(["Goku's Family", 'Pure Saiyans'])).def, 200)
  assert.equal(boost(l, c(['Storied Figures'])).def, 170)
  assert.equal(boost(l, c(['Pure Saiyans'])).def, 0)
})
test('passiva: valores, limites e turnos', () => {
  const fx = parsePassive('*Basic effect(s)*\n- ATK & DEF 250%↑\n- Damage reduction rate 55%↑\n\n*For every Super Attack performed*\n- [∞] ATK & DEF 150%↑ (up to 300%)\n\n*Starting from the 6th turn from entry*\n- DEF 100%↑')
  assert.deepEqual(fx.filter(e => e.k === 'def').map(e => [e.v, e.max, e.from]), [[250, 0, 1], [150, 300, 1], [100, 0, 6]])
  assert.equal(fx.find(e => e.k === 'dr').v, 55)
})
test('regras da fase', () => {
  const [r] = requirements('To take on the stage, you will need to have at least 5 "Movie Bosses" Category characters on your team.', names)
  assert.deepEqual([r.n, r.cats], [5, ['Movie Bosses']])
  assert.equal(requirements('Clear Stage 7 of the Challenge Event "Ultimate Red Zone" once with a Super AGL Type character, a Super TEQ Type character, a Super INT Type character, a Super STR Type character and a Super PHY Type character on your team!', names).length, 5)
  const [six] = requirements('Clear Stage 2 of the Challenge Event "Supreme Magnificent Battle: RE [The Cell Games]" once with 6 "Androids" Category characters on your team! * Friends do not count.', names)
  assert.deepEqual([six.n, six.cats], [6, ['Androids']])
  assert.deepEqual(requirements('Win the Extreme Z-Battle "Welcome to Hell" within 1 minute at Lv. 10 or higher!', names), [])
  assert.ok(banned('The following characters are not allowed to take on this stage: - [Wayward God] Beerus - [A Shot at Victory] Piccolo').has('Wayward God'))
})
test('super do inimigo: 1,4 M com multiplicador 150 dá 3,5 M', () => {
  assert.equal(1400000 * superMult({ sa: 150 }), 3500000)
  assert.equal(Math.round(taken({ dr: 50, def: 1000000, guard: 0 }, { ty: 'STR', cl: 'Super' }, { atk: 1400000, ty: 'STR', cl: 'Super' }, 2.5)), 776250) // golpe médio: +1,5%
  // Em desvantagem, o golpe do inimigo bate em guarda.
  assert.equal(Math.round(taken({ dr: 0, def: 0, guard: 0 }, { ty: 'AGL', cl: 'Super' }, { atk: 1000000, ty: 'STR', cl: 'Extreme' })), 507500)
})
test('dano feito: a defesa sai antes da redução de dano, e o crítico ignora-a', () => {
  const u = { ty: 'STR', cl: 'Super' }, e = { ty: 'STR', cl: 'Super', def: 2e6 }
  assert.equal(Math.round(given({ raw: 5e6, crit: 0, extra: 0 }, u, e, 60)), 1200000)
  assert.equal(Math.round(given({ raw: 5e6, crit: 100, extra: 0 }, u, e, 60)), 3750000)
})
test('ataque e defesa iguais aos da calculadora do dokkan.fyi (Boujack, 2 aliados, líderes 440%, links 40%)', () => {
  const u = unit(read('cards').find(c => c.id === 1035001), { form: 'base', dupes: 4 }, names), ally = { catNames: ['Space-Traveling Warriors'] }
  const s = at(u, 1, [u, ally, ally], { atk: 440, def: 440 }, { atk: 40, def: 40, ki: 0 })
  assert.ok(Math.abs(s.raw / 5494796 - 1) < 1e-4 && Math.abs(s.def / 792891 - 1) < 1e-4, `${s.raw} ${s.def}`)
})
test('página de carta com Super EZA', () => {
  const c = parseCard('# [T\u00edtulo] Nome\n\n## Passive Skill\n\n**P**\n\n- ATK 10%\n\n## Super Extreme Z-Awakening\n\n### Passive Skill\n\n**P**\n\n- ATK 90%\n')
  assert.equal(c.base.pd, '- ATK 10%'); assert.equal(c.seza.pd, '- ATK 90%')
})
test('dados: completos e com equipas válidas', () => {
  const cards = read('cards')
  assert.ok(cards.length > 100)
  const top = cards.filter(c => ['UR', 'LR'].includes(c.r)), bad = top.filter(c => c.base.pd && !parsePassive(c.base.pd).length)
  assert.ok(bad.length < top.length * 0.05, `${bad.length} passivas por ler`)
  const r = build(top.slice(0, 80).map(c => unit(c, { form: forms(c).at(-1), dupes: 1 }, names)), 'bal', names)
  assert.equal(new Set(r.team.map(u => u.same)).size, 6)
  assert.equal(r.rot.flat().length + r.float.length, 7)
  const weak = simulate(r, [{ n: 'fraco', ty: 'STR', cl: 'Super', hp: 1, atk: 1, def: 0 }]), strong = simulate(r, [{ n: 'forte', ty: 'STR', cl: 'Super', hp: 1e12, atk: 1e9, def: 1e9 }])
  assert.equal(simulate(r, Array(57).fill({ n: 'fraco', ty: 'STR', cl: 'Super', hp: 1, atk: 1, def: 0 })).verdict, 'passa')
  assert.equal(weak.verdict, 'passa'); assert.equal(strong.verdict, 'falha')
})
test('tradução: correta, com nomes intactos, e sem estropiar o que não conhece', async () => {
  const { pt } = await import('../js/pt.js')
  assert.equal(pt('*Per "Movie Bosses" Category ally on the team*\n- ATK & DEF 40%↑ (up to 120%)'), '*Por cada aliado da categoria "Movie Bosses" na equipa*\n- ATK & DEF 40%↑ (até 120%)')
  assert.equal(pt('- Something entirely new with the enemy'), '- Something entirely new with the enemy')
})

test('potencial: segue a passiva', () => {
  const c = read('cards').find(x => x.r === 'LR'), p = (pd, sa) => potential(unit({ ...c, eza: null, seza: null, base: { ...c.base, pd, sa: [{ n: 'X', ki: '12', d: sa }] } }, { form: 'base', dupes: 4 }, names)).order[0]
  assert.equal(p('*Basic effect(s)*\n- ATK & DEF 200%↑', 'Raises ATK & DEF for 99 turns and causes supreme damage to enemy'), 'add')
  assert.equal(p('*Basic effect(s)*\n- Launches an additional Super Attack', 'Causes supreme damage to enemy'), 'crit')
  assert.equal(p('*Basic effect(s)*\n- High chance of evading enemy\'s attack\n*For every attack evaded*\n- ATK 20%↑', 'Causes supreme damage to enemy'), 'dodge')
  assert.notEqual(p('*For every attack received*\n- DEF 20%↑', 'Causes supreme damage to enemy'), 'dodge')
})
test('retratos: reconhece uma carta num print sintético, mesmo escurecida, e rejeita o vazio', async () => {
  const { findRows, readCell, WIDTH, COLS, LINES, STEP, X0, Y0 } = await import('../js/retratos.js')
  const d = read('retratos'), all = new Uint8Array(Buffer.from(d.px, 'base64')), size = COLS * LINES * 3, count = 300, px = all.subarray(0, count * size)
  assert.equal(all.length, d.ids.length * size)
  const im = { width: WIDTH, height: 2410, data: new Uint8Array(WIDTH * 2410 * 4) }, y0 = 502
  const draw = (id, row, col, light) => { for (let i = 0; i < COLS * LINES; i++) { const X = Math.round(-1 + col * 217.7 + (X0 + (i % COLS) * STEP) * 0.845), Y = Math.round(y0 + row * 252.8 + (Y0 + Math.floor(i / COLS) * STEP) * 0.845); for (let y = -4; y < 5; y++) for (let x = -4; x < 5; x++) for (let c = 0; c < 3; c++) im.data[((Y + y) * WIDTH + X + x) * 4 + c] = px[(id * COLS * LINES + i) * 3 + c] * light } }
  for (let k = 0; k < 24; k++) draw(k * 11, Math.floor(k / 5), k % 5, k === 7 ? 0.45 : 1)
  const y = findRows(im, px, count)
  assert.ok(Math.abs(y - y0) <= 6)
  const a = readCell(im, px, count, y, 1, 2), b = readCell(im, px, count, y, 0, 3), none = readCell(im, px, count, y, 4, 4)
  assert.equal(a.i, 77); assert.ok(a.light < 0.7); assert.equal(b.i, 33); assert.ok(b.light > 0.7); assert.ok(none.like < 0.6)
})
test('inimigos: lê os valores do texto de um print', async () => {
  const { parseEnemies } = await import('../js/inimigos.js')
  assert.deepEqual(parseEnemies('Phase 1\nHP: 240,000,000\nATK 1,400,000 DEF 1,000,000\nDamage Reduction 60%\nSuper ATK 3,500,000\nHP 3O0,000,000\nATK 2,000,000'), [{ hp: 240000000, atk: 1400000, def: 1000000, dr: 60 }, { hp: 300000000, atk: 2000000 }])
  assert.deepEqual(parseEnemies('HP ATK DEF\n12,500,000 800,000 150,000'), [{ hp: 12500000, atk: 800000, def: 150000 }])
  assert.deepEqual(parseEnemies('ATK +50% when HP is 50% or less\nMissões'), [])
})
test('plano: diz que carta completar e acerta a dificuldade pelos registos', async () => {
  const { plan, compose, calibrate, friends } = await import('../js/engine.js')
  const lr = read('cards').filter(c => c.r === 'LR').slice(0, 24), mk = (c, todo) => unit(c, { form: forms(c).at(-1), dupes: 4, ...(todo && { todo }) }, names)
  const full = lr.map(c => mk(c, true)), foe = atk => [{ n: 'X', ty: 'STR', cl: 'Super', hp: 20000000, atk, def: 100000, sk: [] }]
  const p = plan([], full, [{ key: 'a', phases: foe(300000), need: [], ban: [] }, { key: 'b', phases: foe(9e8), need: [], ban: [] }], names)
  assert.deepEqual(p.now, { a: ['falha', 'passa'], b: ['falha', 'falha'] })
  assert.deepEqual(p.steps[0].wins, ['a']); assert.ok(p.steps[0].cards.length >= 1)
  const res = compose(p.steps[0].team.map(i => full.find(u => u.id === i)), names)
  assert.equal(calibrate(Array(4).fill({ res, phases: foe(300000), won: false })), 1)
  assert.equal(calibrate(Array(5).fill({ res, phases: foe(300000), won: true })), 1)
  let edge = 3e5; while (simulate(res, foe(edge)).won) edge *= 1.1
  assert.ok(calibrate(Array(5).fill({ res, phases: foe(edge / 1.15), won: false })) > 1)
  assert.equal(friends(res.team, full, foe(300000), names).length, 3)
})
test('melhor equipa para uma carta: a carta entra sempre e o líder reforça-a', () => {
  const all = read('cards').filter(c => ['UR', 'LR'].includes(c.r)).map(c => unit(c, { form: forms(c).at(-1), dupes: 4 }, names)), star = all.at(-1)
  const r = build(all.filter(u => u === star || u.same !== star.same), 'bal', names, { star })
  assert.ok(r.team.includes(star)); assert.ok(r.leader === star || boost(r.leader.leader, star).def > 0)
})
test('medalhas: lê as quantidades e encontra o combate certo', async () => {
  const { steps, sources, where } = await import('../js/medalhas.js')
  const path = ['[A] X {10}', 'Dokkan Awakening into [B] X, Y {11} (Awakening Medals: Golden Frieza x77)', 'Extreme Z-Awakening (Awakening Medals: X [Bronze] x15, X [Rainbow] x30, Perdida x1)'], st = steps(path)
  assert.deepEqual(st.map(s => [s.kind, s.id, s.medals.length]), [['dokkan', 11, 1], ['eza', 0, 3]])
  const map = sources([{ name: 'E', quests: [{ id: 5, name: 'Q', diff: 'Z', drops: ['Golden Frieza'] }] }], [{ id: 1, name: 'Outro', for: [99], med: [['X [Bronze]', 5]] }, { id: 2, name: 'X', senemy: {}, for: [11], med: [['X [Bronze]', 5], ['X [Rainbow]', 30]] }])
  assert.equal(where(st[0], map, 11).list[0].key, 'fase/5')
  const w = where(st[1], map, 11)
  assert.deepEqual(w.list.map(x => [x.key, x.gives.length]), [['zn/2', 2]]); assert.deepEqual(w.lost, ['Perdida'])
})
test('vídeo da box: segue a lista a deslizar e avisa quando salta depressa demais', async () => {
  const { follow, WIDTH, COLS, LINES, STEP, X0, Y0 } = await import('../js/retratos.js')
  const d = read('retratos'), size = COLS * LINES * 3, count = 200, px = new Uint8Array(Buffer.from(d.px, 'base64')).subarray(0, count * size)
  const frame = off => {
    const im = { width: WIDTH, height: 1764, data: new Uint8Array(WIDTH * 1764 * 4) }
    for (let k = 0; k < 60; k++) { const top = 502 + Math.floor(k / 5) * 252.8 - off; if (top < 250 || top > 1764) continue
      for (let i = 0; i < COLS * LINES; i++) { const X = Math.round(-1 + (k % 5) * 217.7 + (X0 + (i % COLS) * STEP) * 0.845), Y = Math.round(top + (Y0 + Math.floor(i / COLS) * STEP) * 0.845)
        for (let y = -4; y < 5; y++) if (Y + y >= 492 && Y + y < 1761) for (let x = -4; x < 5; x++) for (let c = 0; c < 3; c++) im.data[((Y + y) * WIDTH + X + x) * 4 + c] = px[(k * 3 * COLS * LINES + i) * 3 + c] } }
    return im
  }
  const slow = follow(px, count); for (let off = 0; off <= 1800; off += 300) slow.feed(frame(off)); slow.end()
  assert.equal(slow.lost, 0); assert.deepEqual([...new Set(slow.cells.map(c => c.i))].sort((a, b) => a - b), Array.from({ length: 60 }, (_, k) => k * 3))
  const fast = follow(px, count); fast.feed(frame(0)); fast.feed(frame(1700)); assert.equal(fast.lost, 1)
})

test('a sequência de medalhas nunca conta com a carta já evoluída', async () => {
  const { steps, progress, before, advance } = await import('../js/medalhas.js')
  const c = read('cards').find(x => x.id === 1011721), list = steps(c.path)
  assert.deepEqual(list.map(x => x.kind), ['z', 'dokkan', 'dokkan', 'eza', 'seza'])
  assert.deepEqual(list.map((_, i) => before(list, c, i)), [null, null, null, 'base', 'eza'])
  let o = { form: 'base', dupes: 2, todo: true }
  for (let i = 0; i <= 5; i++) { o = advance(list, c, o, i); assert.equal(progress(list, c, o), i); assert.equal(!!o.todo, i < 3) }
  assert.deepEqual(o, { form: 'seza', dupes: 2 })
  assert.equal(progress(list, c, undefined), 0)
  assert.equal(progress(list, c, { form: 'base', todo: true, step: 99 }), 3)
})

test('sequência da box: adia a carta que ainda não dá para evoluir', async () => {
  const { sequence } = await import('../js/medalhas.js')
  const mk = (id, m) => [{ id, r: 'UR', path: [`Z-Awakening into [T] N {${id}} (Awakening Medals: ${m} x5)`] }, { form: 'base', todo: true }]
  const map = new Map([['A', [{ key: 'fase/1', name: 'um' }]], ['B', [{ key: 'fase/2', name: 'dois' }]], ['C', [{ key: 'fase/3', name: 'três' }]]])
  const plan = [{ cards: [10], team: [10], wins: ['fase/9'] }, { cards: [20], team: [20], wins: ['fase/1', 'fase/3'] }]
  const out = sequence([mk(10, 'A'), mk(20, 'B'), mk(30, 'C'), mk(40, 'Z')], plan, k => k === 'fase/2' ? 2 : 0, map)
  // 10 vem depois de 20, que é a que dá para fazer já.
  assert.deepEqual(out.map(x => x.c.id), [20, 10, 30, 40])
  assert.deepEqual(out.map(x => x.ok), [2, 0, 2, 1])
  assert.deepEqual(out[0].at.map(s => s.key), ['fase/2']); assert.equal(out[1].wins.length, 1); assert.deepEqual(out[3].at, [])
})

test('trocas: a equipa continua a passar e o pedido da fase cumpre-se', async () => {
  const { swaps } = await import('../js/engine.js')
  const units = read('cards').filter(c => c.r === 'LR').slice(0, 60).map(c => unit(c, { form: forms(c).at(-1), dupes: 4 }, names))
  const phases = [{ n: 'X', ty: 'STR', cl: 'Super', hp: 2e7, atk: 3e5, def: 1e5, sk: [] }], base = build(units, 'bal', names), res = { ...base, sim: simulate(base, phases) }
  assert.equal(res.sim.verdict, 'passa')
  const need = [{ cats: [], names: [], types: [], cls: [], ids: [res.team[1].id], n: 1 }]
  for (const i of [0, 2]) {
    const alt = swaps(res, i, units, names, { phases, need })
    assert.ok(alt.length)
    for (const a of alt) { assert.equal(a.sim.verdict, 'passa'); assert.equal(a.team[i], a.u); assert.equal(new Set(a.team.map(u => u.same)).size, 6); assert.equal(a.friend, res.friend) }
  }
  assert.equal(swaps(res, 1, units, names, { phases, need }).length, 0)
})

test('missões com prazo: junta as que cabem numa partida e diz que cartas completar', async () => {
  const { chores } = await import('../js/engine.js')
  const lr = read('cards').filter(c => c.r === 'LR').slice(0, 30), mk = (c, todo) => unit(c, { form: forms(c).at(-1), dupes: 4, ...(todo && { todo }) }, names)
  const foe = atk => [{ n: 'X', ty: 'STR', cl: 'Super', hp: 2e7, atk, def: 1e5, sk: [] }], req = t => requirements(t, names)
  const five = req('Clear with an AGL Type character, a TEQ Type character, an INT Type character, a STR Type character and a PHY Type character on your team!')
  const list = [{ id: 1, block: 'a', phases: foe(3e5), need: [], ban: [], limit: 0 }, { id: 2, block: 'a', phases: foe(3e5), need: five, ban: [], limit: 0 }, { id: 3, block: 'b', phases: foe(9e8), need: [], ban: [], limit: 0 }, { id: 4, block: 'b', phases: foe(9e8), need: [], ban: [], limit: 0, loose: true }, { id: 5, block: 'a', phases: foe(3e5), need: [], ban: [], limit: 0, deal: true }]
  const all = lr.map(c => mk(c)), out = chores(all, all, list, names)
  assert.deepEqual([1, 2, 3, 4, 5].map(i => out.tasks[i][0]), ['passa', 'passa', 'falha', 'sem', 'sem'])
  assert.equal(out.sets.a.length, 1); assert.deepEqual(out.sets.a[0].ids.sort(), [1, 2]); assert.equal(out.sets.b, undefined)
  assert.equal(new Set(out.sets.a[0].team.map(i => lr.find(c => c.id === i).ty)).size, 5)
  // Sem cartas prontas: a missão fica por fazer e vêm as cartas a completar.
  const none = chores([], lr.map(c => mk(c, true)), list.slice(0, 1), names)
  assert.equal(none.tasks[1][0], 'cartas'); assert.ok(none.tasks[1][1].length); assert.deepEqual(none.sets, {})
})

test('etapas: o desenho por evoluir não se confunde com o final', async () => {
  const { stages } = await import('../js/medalhas.js')
  const get = id => stages(read('cards').find(c => c.id === id))
  assert.deepEqual(get(1034591), [1034570, 1034570, 1034580, 1034590]) // Trunks AGL: o Z-Awakening não muda o desenho
  assert.deepEqual(get(1012220), [1012220, 1012220]) // SSR
  assert.deepEqual(get(1021651), [1021650])
})

test('cartas grátis: só ajudam as que dão combates novos, e nunca se misturam com as da box', async () => {
  const { plan, gifts } = await import('../js/engine.js')
  const lr = read('cards').filter(c => c.r === 'LR'), mk = (c, dupes, form) => unit(c, { form, dupes, todo: true }, names), weak = lr.slice(-12).map(c => ({ ...mk(c, 0, 'base'), own: { form: 'base', dupes: 0 } }))
  const foe = atk => [{ n: 'X', ty: 'STR', cl: 'Super', hp: 20000000, atk, def: 100000, sk: [] }], gift = lr.slice(0, 20).filter(c => !weak.some(u => u.same === c.same)).map(c => mk(c, 4, forms(c).at(-1)))
  const fights = [...Array.from({ length: 40 }, (_, i) => 5e4 * 1.1 ** i), 9e8].map((a, i) => ({ key: 'k' + i, phases: foe(a), need: [], ban: [] })), p = plan(weak, weak, fights, names), list = gifts(p.miss, gift, p.steps, names)
  assert.ok(list.length)
  for (const g of list) { assert.ok(gift.some(u => u.id === g.id) && g.team.includes(g.id)); assert.ok(g.wins.every(k => p.now[k][0] !== 'passa')); assert.equal(g.team.filter(i => gift.some(u => u.id === i)).length, 1) }
  assert.deepEqual(gifts(p.miss, [], p.steps, names), [])
})

test('farm do super ataque: percentagem por forma, cópia a 100% e o que está aberto primeiro', async () => {
  const { farm } = await import('../js/medalhas.js')
  const c = { id: 9, free: true, path: ['A {8}'] }, a = { id: 3, free: true, path: ['B {1}'] }, b = { id: 6, free: true, path: [] }, paid = { id: 7, path: [] }
  const of = new Map([[8, c], [9, c], [1, a], [2, a], [3, a], [6, b], [7, paid]]), at = k => k === a ? [{ on: 2 }] : k === b ? [{ on: 0 }] : []
  const l = farm(c, { 8: 3, 9: 4, 1: 2, 2: 3, 3: 4, 6: 1, 7: 4 }, [0, 1, 5, 50, 100, 100], i => of.get(i), at)
  assert.deepEqual(l.map(x => [x.c.id, x.on]), [[3, 2], [6, 0], [9, -1]])
  assert.deepEqual(l[0].rates, [[2, 5, true], [3, 50, false], [4, 100, false]])
  assert.deepEqual(l[2].rates, [[3, 100, true]])
  // A forma que sai tem outro nome e não serve: só conta depois de acordar.
  assert.deepEqual(farm(c, { 2: 3 }, [0, 1, 5, 50, 100, 100], i => of.get(i), at)[0].rates, [[3, 50, false]])
})

test('Ultimate Clash: lê os inimigos em japonês e faz equipas de 7 sem repetir personagens', async () => {
  const { parseClash } = await import('../scripts/fyi.mjs'), { clashFoes, clashTeam } = await import('../js/engine.js')
  const row = (a, b, hp, atk, sup) => `<tr><td>レベル${a}</td><td><p>${b}属性</p></td><td>【ギミック情報】<br>なし<br>・HP${hp}<br>・通常ATK${atk}<br>・必殺ATK${sup}</td></tr>`
  const head = '<table><tr><th>レベル</th><th>敵/属性</th><th>特徴</th></tr>', page = `<h3>第112回ドッカン大乱戦が開催</h3>${head}${row(1, '天津飯超力', '約6000万', '約25万', '約65万')}${row('2<br>（BOSS）', 'スラッグ極速', '約3億6000万', '約45〜70万', '約135万')}</table>${head}${row(1, 'ナッパ極力', '約1億', '約23万', '約55万')}</table>`
  const p = parseClash(page)
  assert.equal(p.n, 112)
  assert.deepEqual(p.foes, [{ lv: 1, boss: false, n: '天津飯', cl: 'Super', ty: 'STR', hp: 6e7, atk: 250000, sup: 650000 }, { lv: 2, boss: true, n: 'スラッグ', cl: 'Extreme', ty: 'AGL', hp: 3.6e8, atk: 700000, sup: 1350000 }])
  assert.equal(parseClash('<p>outra coisa</p>'), null)
  const units = read('cards').filter(c => c.r === 'LR').slice(0, 40).map(c => unit(c, { form: forms(c).at(-1), dupes: 4 }, names)), foe = clashFoes(p.foes)[0], a = clashTeam(units, names, foe), used = [...a.team, a.friend]
  assert.equal(new Set(used.map(u => u.same)).size, 7); assert.equal(a.sim.verdict, 'passa')
  const b = clashTeam(units.filter(u => !used.includes(u)), names, foe)
  assert.ok([...b.team, b.friend].every(u => !used.includes(u)))
  assert.ok(clashTeam(units.slice(0, 5), names, foe).error)
})

test('Frontier: dois grupos de 3, com as cartas e o líder pedidos', async () => {
  const { groups } = await import('../js/engine.js')
  const units = read('cards').filter(c => ['UR', 'LR'].includes(c.r)).slice(0, 200).map(c => unit(c, { form: forms(c).at(-1), dupes: 4 }, names)), cat = 'Movie Bosses'
  const need = requirements(`Clear Node 1 with at least 3 "${cat}" Category characters on your team!`, names), boss = units.findLast(u => !u.catNames.includes(cat))
  const g = groups(units, names, { need, leader: boss.id, rounds: [[{ ty: 'STR', cl: 'Extreme' }]] })
  assert.deepEqual(g.groups.map(x => x.length), [3, 3]); assert.equal(new Set(g.team.map(u => u.same)).size, 6)
  assert.ok(g.team.filter(u => u.catNames.includes(cat)).length >= 3); assert.equal(g.missing.length, 0)
  assert.ok(!g.noLeader && g.groups.some(x => x[0].u.id === boss.id))
  assert.ok(groups(units.slice(0, 4), names).error)
})

test('links: valores do nível 1 e do nível 10', () => {
  const fx = d => Object.fromEntries(Object.entries(linkFx(d)).filter(([, v]) => v))
  assert.deepEqual(fx('DEF + 20%'), { def: 20 })
  assert.deepEqual(fx("Ki +2 and ATK, DEF & chance of evading enemy's attack (including Super Attack) +5%"), { atk: 5, def: 5, ki: 2, dodge: 5 })
  assert.deepEqual(fx('Ki +2 and ATK & chance of performing a critical hit +5%'), { atk: 5, ki: 2, crit: 5 })
  assert.deepEqual(fx("All enemies' DEF -10% and Ki +2"), { ki: 2 })
  assert.deepEqual(fx('Recovers 5% HP and reduces damage received by 5%'), { dr: 5 })
  assert.ok(nm.links.every(l => l[3]), 'todos os links têm o nível 10')
})

test('links a nível 10 nunca dão uma equipa pior do que a nível 1', () => {
  const cards = read('cards').filter(c => c.free && ['UR', 'LR'].includes(c.r)).slice(0, 30)
  const top = { ...names, low: names, links: new Map(nm.links.map(([i, n, , d]) => [i, [n, d]])) }
  const units = cards.map(c => unit(c, { form: forms(c).at(-1), dupes: 4 }, names))
  for (const atk of [3e5, 1.2e6]) {
    const foe = { n: 'x', ty: 'AGL', cl: 'Extreme', hp: 3e7, atk, def: 1e5, hits: 5, sup: 1, sk: [] }
    const a = clashTeam(units, names, foe).sim, b = clashTeam(units, top, foe).sim
    assert.ok(b.rank >= a.rank - 0.02, `${atk}: ${a.rank} → ${b.rank}`)
  }
})
test('captura: reconhece a carta e os links pelo texto lido', () => {
  const cards = read('cards'), idx = index(cards.map(c => ({ kind: 'carta', id: c.id, text: `${c.title} ${c.name}` })))
  assert.equal(match(idx, 'Link Skill\nIntergalactic World Tournament Takeover\nBoujack\nHP 12345')[0].id, 1035001)
  assert.deepEqual(match(idx, 'Definições\nVolume\nSair'), [])
  assert.deepEqual(linksIn(nm.links, 'Link Skill\nSuper Saiyan Kamehameha\nFierce Battle').map(i => names.links.get(i)[0]).sort(), ['Fierce Battle', 'Kamehameha', 'Super Saiyan'])
})
test('dicas: cada uma aponta para um texto e uma fonte', () => {
  for (const [event, , missions, text, src] of read('guias')) assert.ok(event && Array.isArray(missions) && text && src.startsWith('https://'))
})
test('missões e regras saem em português', () => {
  const all = [...read('missions').flatMap(g => g.list.map(m => m.d || m.n)), ...read('events').flatMap(a => a.quests.flatMap(q => q.req.map(r => r[0])))]
  assert.ok(all.filter(t => leftover(mission(t))).length < all.length * 0.03)
})

test('treino de links: seis cartas diferentes e links bem contados', () => {
  const c = (id, links, same = id) => ({ id, same, links }), pool = [c(1, [1, 2, 3]), c(2, [1, 2, 3]), c(3, [1, 2, 3], 2), c(4, [4, 5]), c(5, [4, 5]), c(6, [1, 4]), c(7, [2, 5]), c(8, [9])]
  const t = training(pool, { 1: 10 })
  assert.equal(t.team[0].id, 1); assert.equal(new Set(t.team.map(x => x.same)).size, 6); assert.ok(!t.team.some(x => x.id === 8))
  assert.deepEqual(t.lit, [3, 3, 2, 2, 2, 2])
  assert.equal(training(pool.slice(0, 6)), null)
})
