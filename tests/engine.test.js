import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseLeader, boost, parsePassive, requirements, banned, superMult, taken, unit, build, simulate, forms, potential } from '../js/engine.js'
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
  assert.equal(Math.round(taken({ dr: 50, def: 1000000, guard: 0 }, { ty: 'STR', cl: 'Super' }, { atk: 1400000, ty: 'STR', cl: 'Super' }, 2.5)), 750000)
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
