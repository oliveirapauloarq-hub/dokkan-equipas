// Atualiza data/*.json. Uso: node scripts/update.mjs [cards|events|zbattles|missions|origens|extra|retratos] (sem argumento: tudo)
import fs from 'node:fs'
import { get, part, props, parseCard } from './fyi.mjs'

import { png } from './png.mjs'
import { fingerprint } from '../js/retratos.js'

const file = n => new URL(`../data/${n}.json`, import.meta.url)
const load = (n, d) => fs.existsSync(file(n)) ? JSON.parse(fs.readFileSync(file(n), 'utf8')) : d
const save = (n, v) => { const t = file(n + '.tmp'); fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, file(n)) }
const flat = s => (s ?? '').replace(/<br ?\/?>/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s*\n\s*/g, ' ').replace(/ {2,}/g, ' ').trim()
const now = Date.now()
const REVIEW = 60 // cartas antigas revistas por execução, para apanhar correções da fonte

async function pages(path, key) {
  const all = []
  for (let p = 1; ; p++) {
    const box = (await props(`${path}?page=${p}`))[key]
    all.push(...box.data)
    if (!box.data.length || (box.meta?.last_page && p >= box.meta.last_page)) return all
  }
}

async function cards() {
  const old = new Map(load('cards', []).map(c => [c.id, c])), first = await props('characters')
  const list = await pages('characters', 'characters')
  if (list.length < old.size * 0.9) throw new Error(`listagem incompleta: ${list.length} cartas, antes ${old.size}`)
  const version = c => [c.release_dates.latest, c.has_eza, c.has_seza].join()
  const review = new Set([...old.values()].sort((a, b) => a.seen - b.seen).slice(0, REVIEW).map(c => c.id))
  const out = []
  let n = 0
  for (const c of list) {
    const prev = old.get(c.id)
    if (prev && prev.v === version(c) && !review.has(c.id)) { out.push(prev); continue }
    const md = await get(`characters/${c.id}.md`)
    if (!md) { if (prev) out.push(prev); continue }
    out.push({
      id: c.id, name: flat(c.name), cid: c.character_id, same: c.canonical_id, r: c.rarity_text, ty: c.type_text, cl: c.awakening_type_text, cost: c.cost,
      img: c.thumbnail_id, st: c.stats, ki: c.ki_multipliers, hp: c.hidden_potential && [c.hidden_potential.hp, c.hidden_potential.atk, c.hidden_potential.def],
      links: c.link_skill_ids, free: c.is_freely_obtainable, rel: c.release_dates, v: version(c), seen: now, ...parseCard(md),
    })
    if (++n % 100 === 0) { console.log(`cartas lidas: ${n}`); const done = new Set(out.map(x => x.id)); save('cards', [...out, ...[...old.values()].filter(x => !done.has(x.id))]) }
  }
  save('cards', out)
  save('names', { links: first.link_skills.map(l => [l.id, l.name, flat(l.description)]), cats: first.categories.map(c => [c.id, c.name]) })
  console.log(`cartas: ${out.length} (${n} lidas de novo)`)
}

const enemy = e => ({
  b: e.battle, n: e.character.name, ty: e.character.type_text, cl: e.character.awakening_type_text, img: e.character.thumbnail_id, hp: e.hp, atk: e.atk, def: e.def, hits: e.turn_attacks, sup: Math.max(0, ...(e.ai ?? []).flat().filter(a => a.action_type === 'Super Attack').map(a => a.max_per_turn)),
  sa: Math.max(0, ...(e.character.super_attacks ?? []).map(s => s.atk_multiplier + s.atk_multiplier_level_bonus * (s.level ?? 0))),
  sk: (e.skills ?? []).map(s => [s.type, s.name, (s.values ?? [])[0] ?? null, s.description]),
})

const medals = l => [...new Set((l ?? []).filter(d => d.item_type === 'AwakeningItem' && d.item).map(d => flat(d.item.name)))]
// Medalhas de uma Extreme Z-Battle e o primeiro nível que as dá.
const levels = s => { const out = {}; for (const c of s?.check_points ?? []) for (const n of medals((c.normal_reward_tables ?? []).flatMap(t => t.normal_rewards ?? []))) out[n] = Math.min(out[n] ?? 99, c.level); return Object.entries(out) }

async function events() {
  const old = new Map(load('events', []).flatMap(a => a.quests).map(q => [q.id, q])), areas = await pages('stages/events', 'areas'), out = []
  let n = 0
  for (const a of areas) {
    const quests = []
    for (const q of a.quests) {
      const id = q.stages.at(-1)?.id
      if (!id) continue
      if (old.has(q.id) && old.get(q.id).stage === id && old.get(q.id).drops) { quests.push(old.get(q.id)); continue }
      const page = await props(`stages/${id}`), s = page?.stage
      if (!s) continue
      quests.push({ id: q.id, stage: id, name: flat(q.name), diff: s.difficulty, start: q.start_date, req: (page.restrictions ?? []).map(r => [flat(r.description), r.categories.map(c => c.id)]), bonus: (s.quest.category_bonuses ?? []).map(b => b.category?.id ?? b.id), enemies: s.enemies.map(enemy), drops: medals(s.boss_drops) })
      if (++n % 50 === 0) console.log(`fases lidas: ${n}`)
    }
    if (quests.length) out.push({ id: a.id, name: flat(a.name), img: a.images?.banner, quests })
    if (n) { const done = new Set(out.map(x => x.id)); save('events', [...out, ...load('events', []).filter(x => !done.has(x.id))]) }
  }
  save('events', out)
  console.log(`eventos: ${out.length} (${n} fases novas)`)
}

async function zbattles() {
  const old = new Map(load('zbattles', []).map(z => [z.id, z])), xml = await get('sitemap.xml')
  const map = await get(xml.match(/https:\/\/dokkan\.fyi\/(\S*sitemap-z-battles\.xml)/)[1])
  const out = []
  for (const id of [...new Set([...map.matchAll(/z-battles\/(\d+)</g)].map(m => +m[1]))]) {
    if (old.get(id)?.seen > now - 14 * 864e5 && old.get(id).med) { out.push(old.get(id)); continue }
    const p = await props(`z-battles/${id}`)
    if (!p) continue
    const last = l => { const x = l?.at(-1); return x && enemy({ battle: x.level, character: x.enemy_card, hp: x.hp, atk: x.atk, def: x.def, skills: x.skills }) }
    out.push({ id, name: p.stage.name, nick: p.stage.nickname, img: p.stage.images?.banner, super: p.stage.has_super, enemy: last(p.levels), ...(p.superLevels && { senemy: last(p.superLevels) }), med: levels(p.stage), smed: levels(p.superStage), good: (p.stage.beneficial_items ?? []).map(b => [b.label, b.categories.map(c => c.id), b.link_skills.map(l => l.id)]), for: (p.stage.eza_characters ?? []).map(c => c.id), seen: now })
  }
  save('zbattles', out)
  console.log(`Z-Battles: ${out.length}`)
}

async function missions() {
  const out = []
  for (const c of await pages('missions', 'categories')) {
    if (!c.is_indefinite && new Date(c.ends_at.replace(' ', 'T') + 'Z') < now) continue
    const m = (await props(`missions/${c.id}`))?.category
    if (m) out.push({ id: c.id, img: m.img, ends: c.is_indefinite ? null : c.ends_at, campaign: m.campaign?.name ?? m.campaign?.title ?? null, list: m.missions.map(x => ({ id: x.id, n: flat(x.name), d: flat(x.description), ch: x.characters.map(y => y.id), rw: x.rewards.map(r => [r.item?.name ?? r.item?.type ?? r.item_type, r.quantity, ...(r.item_type === 'Card' ? [r.item_id] : [])]) })) })
  }
  save('missions', out)
  console.log(`grupos de missões ativos: ${out.length}`)
}

// Onde se ganha cada carta grátis UR e LR: loja (t), fases (d) e torneio (w). A fonte só o diz na primeira forma da carta.
async function origens() {
  const old = load('origens', {}), out = {}, list = load('cards', []).filter(c => c.free && ['UR', 'LR'].includes(c.r))
  const stale = new Set(list.filter(c => old[c.id]?.at < now - 7 * 864e5).sort((a, b) => old[a.id].at - old[b.id].at).slice(0, REVIEW).map(c => c.id))
  let n = 0
  for (const c of list) {
    if (old[c.id] && !stale.has(c.id)) { out[c.id] = old[c.id]; continue }
    const p = await part(`characters/${c.path[0]?.match(/\{(\d+)\}/)?.[1] ?? c.id}`, 'Character/CharacterShow', 'character,dropRewardStages')
    const x = p?.character?.data ?? p?.character
    if (!x) { if (old[c.id]) out[c.id] = old[c.id]; continue }
    out[c.id] = {
      at: now, t: (x.treasure_exchanges ?? []).map(e => [flat(e.treasure_item.name), e.discounted_price ?? e.price, e.ends_at]),
      d: [...new Map((p.dropRewardStages ?? []).map(s => [s.quest_id, [s.quest_id, s.difficulty]])).values()], ...(x.is_world_tournament_reward && { w: true }),
    }
    if (++n % 25 === 0) { console.log(`origens lidas: ${n}`); save('origens', { ...old, ...out }) }
  }
  save('origens', out)
  console.log(`origens: ${Object.keys(out).length} (${n} lidas de novo)`)
}

async function extra() {
  const mem = (await pages('support-memories', 'supportMemories')).map(m => ({ id: m.id, name: m.name, d: flat(m.description), film: m.support_film?.name, all: m.lasts_entire_battle, fx: (m.effects ?? []).map(e => [e.type, e.values, e.turns, e.calculation]) }))
  const sum = (await pages('summons', 'summons')).map(s => ({ id: s.id, name: flat(s.name), d: flat(s.description_text), from: s.starts_at, to: s.ends_at, img: s.banner }))
  const news = (await props('news')).announcements.data.map(x => ({ id: x.id, t: flat(x.title), at: x.start_at, tab: x.tab, img: x.banner }))
  save('extra', { mem, sum, news })
  console.log(`memories: ${mem.length}, banners: ${sum.length}, notícias: ${news.length}`)
}

// Impressões digitais dos retratos, para a app reconhecer as cartas num print da box. Só descarrega os que faltam.
async function retratos() {
  const old = load('retratos', { ids: [], none: [], px: '' }), had = new Set([...old.ids, ...old.none])
  const want = new Set(load('cards', []).flatMap(c => [c.img, ...(c.path ?? []).flatMap(p => [...p.matchAll(/\{(\d+)\}/g)].map(m => Math.floor(m[1] / 10) * 10))]))
  const ids = [...old.ids], none = [...old.none], px = [Buffer.from(old.px, 'base64')]
  for (const id of want) {
    if (had.has(id)) continue
    const res = await fetch(`https://cdn.dokkan.fyi/assets/en/character/thumb/card_${id}_thumb/card_${id}_thumb.png`, { signal: AbortSignal.timeout(30000) })
    if (res.status === 404 || res.status === 403) { none.push(id); continue }
    if (!res.ok) throw new Error(`retrato ${id}: ${res.status}`)
    px.push(fingerprint(png(Buffer.from(await res.arrayBuffer())).d)); ids.push(id)
  }
  save('retratos', { ids, none, px: Buffer.concat(px).toString('base64') })
  console.log(`retratos: ${ids.length} (${ids.length - old.ids.length} novos)`)
}

const jobs = { cards, events, zbattles, missions, origens, extra, retratos }, only = process.argv.slice(2)
for (const [name, job] of Object.entries(jobs)) {
  if (only.length && !only.includes(name)) continue
  // Uma fonte com erro não pode estragar nem parar as restantes: os dados anteriores ficam.
  try { await job() } catch (e) { console.error(`ERRO em ${name}: ${e.message}`); process.exitCode = 1 }
}
save('meta', { at: new Date().toISOString() })
