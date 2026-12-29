import { pt } from './pt.js'
import { readEnemies, readText } from './inimigos.js'
import { index, match, linksIn } from './captar.js'
import { steps, sources, where, progress, before, advance, sequence, farm, stages } from './medalhas.js'
import { mission } from './missoes.js'
import { findRows, readCell, sure, follow, WIDTH } from './retratos.js'
import { MODES, forms, unit, options, memories, requirements, banned, enemyDr, potential, compose, friends, swaps, harder, calibrate, clashFoes, clashTeam, groups, training } from './engine.js'
import { teamImage } from './imagem.js'

// Os Android com o WebView por atualizar ainda não têm isto.
Object.groupBy ??= (list, key) => list.reduce((o, x) => { (o[key(x)] ??= []).push(x); return o }, {})

const $ = s => document.querySelector(s), view = $('#view')
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const num = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' mM' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : String(Math.round(n))
const FORM = { base: 'Normal', eza: 'EZA', seza: 'Super EZA' }, DUPES = ['55%', '69%', '79%', '90%', '100%'], ORDER = { LR: 0, UR: 1, SSR: 2, SR: 3, R: 4, N: 5 }
const CDN = 'https://cdn.dokkan.fyi/assets/en/'

// Cada conta do jogo tem a sua box.
const acc = JSON.parse(localStorage.getItem('contas') ?? 'null') ?? { on: 1, list: [{ id: 1, name: 'Conta 1', own: JSON.parse(localStorage.getItem('own') ?? '{}') }, { id: 2, name: 'Conta 2', own: {} }] }
const current = () => acc.list.find(a => a.id === acc.on) ?? acc.list[0]
// Leituras antigas guardaram como "por fazer" cartas já evoluídas a que só faltava treino (as acabadas em 0 ainda evoluem).
for (const a of acc.list) for (const [i, o] of Object.entries(a.own)) if (o.step === 99) { if (i % 10) delete o.todo; delete o.step }
let own = current().own, english = localStorage.getItem('en') === '1'
// Nível dos links da conta ativa: 1 por omissão. A fonte só dá os valores do nível 1 e do 10.
const linkLevel = () => current().links === 10 ? 10 : 1
const setLinks = () => {
  if (!db.links) return
  const at = max => new Map(db.links.map(([i, n, d, top]) => [i, [n, max ? top ?? d : d, d, top]])), max = linkLevel() === 10
  names.links = at(max); names.low = max ? { ...names, low: null, links: at(false) } : null
}
const saveOwn = () => { setLinks(); current().own = own; localStorage.setItem('contas', JSON.stringify(acc)); count(); later() }
const db = {}, filter = { q: '', ty: '', r: '', cat: '', tab: '', sort: '' }
let names, byId
// Inimigos lidos de prints, por fase. Ficam neste telemóvel e só contam enquanto a fonte não tiver os dela.
const foes = JSON.parse(localStorage.getItem('inimigos') ?? '{}')
const useFoes = () => { for (const q of db.events.flatMap(a => a.quests)) if (q.mine || !q.enemies.length) { q.enemies = foes[q.stage] ?? []; q.mine = true } }

async function load() {
  const json = n => fetch(`data/${n}.json`).then(r => r.ok ? r.json() : null).catch(() => null)
  const [cards, nm, events, zb, missions, extra, meta, from, train, modes, tips] = await Promise.all(['cards', 'names', 'events', 'zbattles', 'missions', 'extra', 'meta', 'origens', 'treino', 'modos', 'guias'].map(json))
  if (!cards || !nm) { view.innerHTML = '<p class="empty">Não consegui carregar as cartas. Verifica a ligação à internet e abre a app outra vez.</p>'; return }
  Object.assign(db, { cards: cards.sort((a, b) => ORDER[a.r] - ORDER[b.r] || (b.rel.latest ?? '').localeCompare(a.rel.latest ?? '')), events: events ?? [], zb: zb ?? [], missions: missions ?? [], extra: extra ?? { mem: [], sum: [], news: [] }, meta: meta ?? {}, from: from ?? {}, train: train ?? { g: {} }, tips: tips ?? [], modes: modes ?? { frontier: [] } })
  names = { cats: new Map(nm.cats), catSet: new Set(nm.cats.map(c => c[1])) }
  db.links = nm.links; setLinks()
  byId = new Map(cards.map(c => [c.id, c]))
  // Prémios de missões que são cartas: a fonte só dá o número da primeira forma.
  const first = new Map(cards.flatMap(c => [c.id, ...c.path.flatMap(p => [...p.matchAll(/\{(\d+)\}/g)].map(m => +m[1]))].map(i => [i, c])))
  db.formOf = first
  db.given = new Map()
  for (const g of db.missions) for (const m of g.list) for (const x of m.rw) if (x[2]) { const c = first.get(x[2]); x[0] = c?.name ?? ([1002630, 1002640, 1002650, 1005480].includes(x[2]) ? 'Estátua do Hercule (Zeni)' : 'Carta'); if (c) db.given.set(c.id, [...(db.given.get(c.id) ?? []), m]) }
  useFoes(); tune(); count(); route()
}

// Uma carta está completa quando está na última evolução. O nível não conta: o utilizador treina-a na hora.
const undone = (c, o) => o.todo || o.form !== forms(c).at(-1), maxed = (c, o) => undone(c, o) ? { ...o, form: forms(c).at(-1), todo: true } : o

// Resultados que o utilizador registou, por conta: { key, won, team: [[id, form, dupes]] }.
const games = JSON.parse(localStorage.getItem('jogos') ?? '{}')
let factor = 1
function tune() {
  const list = Object.values(games).flat().slice(-60).flatMap(g => {
    const x = context(...g.key.split('/')), team = g.team.filter(([i]) => byId.has(i)).map(([i, form, dupes]) => unit(byId.get(i), { form, dupes }, names))
    return x?.phases.length && team.length === 6 ? [{ res: compose(team, names), phases: x.phases, won: g.won }] : []
  })
  factor = calibrate(list)
}
const saveGames = () => { localStorage.setItem('jogos', JSON.stringify(games)); tune() }
const beaten = key => (games[current().id] ?? []).some(g => g.won && g.key === key)

// Veredito guardado da box inteira. Só vale enquanto a box, os dados e os registos forem os mesmos.
const plans = JSON.parse(localStorage.getItem('planos') ?? '{}')
const stamp = () => { let h = 0; for (const ch of JSON.stringify([9, own, foes, factor, (db.meta.at ?? '').slice(0, 10), linkLevel()], (k, v) => k === 'step' ? undefined : v)) h = (h * 31 + ch.charCodeAt(0)) | 0; return h }
const verdicts = () => { const p = plans[current().id]; return p?.stamp === stamp() ? p : null }
// Missões que o utilizador já fez, por conta.
const did = JSON.parse(localStorage.getItem('feitas') ?? '{}'), isDone = id => (did[current().id] ?? []).includes(id)
const setDone = (id, on) => { const l = (did[current().id] ?? []).filter(x => x !== id); did[current().id] = on ? [...l, id] : l; localStorage.setItem('feitas', JSON.stringify(did)) }
// Cartas que o utilizador já tem no máximo, por conta: sa (super ataque) e links.
const marks = JSON.parse(localStorage.getItem('marcas') ?? '{}'), marked = (k, id) => (marks[current().id]?.[k] ?? []).includes(id)
const setMark = (k, id, on) => { const m = marks[current().id] ??= {}, l = (m[k] ?? []).filter(x => x !== id); m[k] = on ? [...l, id] : l; localStorage.setItem('marcas', JSON.stringify(marks)) }
const badge = (key, p) => { const v = p?.now[key]; return `${beaten(key) ? '<span class="v passa">✓ Já passaste</span>' : ''}${v ? ` <span class="v ${v[0]}">${v[0] !== 'passa' && v[1] === 'passa' ? '⬆ Passa se completares cartas' : VERDICT[v[0]]}</span>` : ''}` }
const count = () => { $('#count').textContent = `${current().name} · ${Object.keys(own).length}` }

// Retrato como no jogo: tipo em cima, raridade em baixo (só na forma final, que é a que se conhece) e estado por baixo.
const pic = (c, img = c.img) => `<div class="face" style="--t:var(--${c.ty})"><div class="pic" style="--t:var(--${c.ty})">${esc(c.ty)}<img loading="lazy" alt="" src="${CDN}character/thumb/card_${img}_thumb/card_${img}_thumb.png" onerror="this.remove()"></div><i class="ty">${c.ty}</i>${img === c.img ? `<i class="ra">${c.r}</i>` : ''}</div>`
const lv = (t, cls = '') => t ? `<i class="lv ${cls}">${esc(t)}</i>` : ''
const state = (c, o = own[c.id]) => !o ? '' : o.todo ? lv('⬆ EVOLUIR', 'up') : undone(c, o) ? lv('FALTA EZA', 'ok') : lv('PRONTA', 'ok')
const ico = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`
// Desenho da carta como o utilizador a tem agora, e não na forma final.
const art = (c, o = own[c.id]) => { const l = stages(c); return o?.todo && l.length ? l[Math.min(o.step ?? 0, l.length - 1)] : c.img }
const card = (c, sub = '', img) => `<a class="unit" href="#/carta/${c.id}">${pic(c, img)}${lv(sub)}<span>${esc(c.name)}</span></a>`
const banner = p => p ? `<img class="banner" loading="lazy" alt="" src="${p.startsWith('http') ? esc(p) : CDN + esc(p) + (/\.\w+$/.test(p) ? '' : '.png')}" onerror="this.remove()">` : ''
const tr = s => english ? s ?? '' : pt(s)
const mt = s => english ? s ?? '' : mission(s)
const LINK = [[/; plus an additional/g, ', e mais'], [/All enemies' DEF/gi, 'DEF dos inimigos'], [/chance of performing a critical hit/g, 'hipótese de crítico'], [/chance of evading enemy's attack \(including Super Attack\)/g, 'hipótese de esquivar (super ataques incluídos)'], [/reduces damage received by/g, 'dano recebido −'], [/Recovers?/gi, 'recupera'], [/when performing a Super Attack/g, 'ao fazer super ataque'], [/when HP is (\d+%) or (?:below|less)/g, 'com HP a $1 ou menos'], [/ (?:and|&) /g, ' e '], [/− (\d)/g, '−$1'], [/\+ (\d)/g, '+$1']]
const linkText = s => english ? s ?? '' : LINK.reduce((t, [a, b]) => t.replace(a, b), s ?? '?').replace(/^./, x => x.toUpperCase())
const text = s => esc(tr(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\*(.+)\*$/gm, '<b class="dim">$1</b>')

function cartas() {
  const cats = [...names.cats].sort((a, b) => a[1].localeCompare(b[1]))
  const sel = (k, label, list) => `<select data-f="${k}" aria-label="${label}"><option value="">${label}</option>${list.map(([v, n]) => `<option value="${esc(v)}" ${filter[k] == v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
  const tab = filter.tab || (Object.keys(own).length ? 'minhas' : 'todas'), hot = filter.q || filter.ty || filter.r || filter.cat
  $('#tools').innerHTML = '<button id="find" aria-label="Procurar e filtrar" aria-expanded="' + !!hot + '">' + ico('find') + '</button><button id="read" aria-label="Ler a minha box, com vídeo ou prints">' + ico('cam') + '</button>'
  $('#mid').innerHTML = '<button id="read2">Ler a box</button><select id="sort" aria-label="Ordenar">' + Object.entries({ '': 'Raridade', cost: 'Custo', ty: 'Tipo', new: 'Recentes' }).map(([v, n]) => `<option value="${v}" ${filter.sort === v ? 'selected' : ''}>${n} ▼</option>`).join('') + '</select>'
  view.innerHTML = `<div class="tabs" role="group" aria-label="Que cartas ver">${[['minhas', 'As minhas'], ['evoluir', 'Evoluir'], ['todas', 'Marcar']].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div>
  <div class="bar" id="filters" ${hot ? '' : 'hidden'}><input data-f="q" type="search" placeholder="Procurar por nome ou título" aria-label="Procurar" value="${esc(filter.q)}">${sel('ty', 'Tipo', ['AGL', 'TEQ', 'INT', 'STR', 'PHY'].map(x => [x, x]))}${sel('r', 'Raridade', Object.keys(ORDER).map(x => [x, x]))}${sel('cat', 'Categoria', cats)}</div>
  <input id="shots" type="file" accept="image/*,video/*" multiple hidden>
  ${tab === 'todas' ? '<p class="dim">Toca numa carta para a marcar como tua. Mantém o dedo em cima para ver os detalhes.</p>' : ''}<div id="list"></div><details><summary>Como ler a box</summary><p class="dim">Liga a gravação de ecrã do telemóvel, com o jogo já no ecrã Character Growth, separador Training, no topo da lista. Espera um segundo e desliza devagar até ao fim. Depois carrega aqui o vídeo. Também podes usar prints. Nada sai do telemóvel.</p></details>
  <details><summary>Guardar ou repor a minha box</summary><div class="bar"><button id="exp">Guardar cópia</button><button id="imp">Repor cópia</button><input id="file" type="file" accept=".json" hidden></div></details>`
  let shown = 120
  const draw = () => {
    const q = filter.q.toLowerCase().split(/\s+/).filter(Boolean)
    const list = db.cards.filter(c => (!filter.ty || c.ty === filter.ty) && (!filter.r || c.r === filter.r) && (!filter.cat || c.cats.includes(+filter.cat)) && (tab === 'todas' || own[c.id] && (tab === 'minhas' || undone(c, own[c.id]))) && q.every(w => (c.name + ' ' + c.title).toLowerCase().includes(w)))
    if (filter.sort) list.sort({ cost: (a, b) => b.cost - a.cost, ty: (a, b) => a.ty.localeCompare(b.ty), new: (a, b) => (b.rel.latest ?? '').localeCompare(a.rel.latest ?? '') }[filter.sort])
    $('#list').innerHTML = `<p class="dim">${list.length} ${list.length === 1 ? 'carta' : 'cartas'}</p>${list.length || tab === 'todas' ? '' : `<p class="empty">${tab === 'minhas' ? 'Ainda não há cartas aqui. Carrega em "Ler a box" ou marca-as no separador Marcar.' : 'Nada por evoluir. 👏'}</p>`}<div class="grid box5">${list.slice(0, shown).map(c => tab === 'todas' ? `<button class="unit ${own[c.id] ? '' : 'off'}" data-id="${c.id}" aria-pressed="${!!own[c.id]}" aria-label="${esc(`${c.r} ${c.ty} ${c.title} ${c.name}`)}">${pic(c, art(c))}${state(c)}</button>` : `<a class="unit" href="#/carta/${c.id}" aria-label="${esc(`${c.r} ${c.ty} ${c.title} ${c.name}`)}${own[c.id].todo ? ', por evoluir' : ''}">${pic(c, art(c))}${state(c)}</a>`).join('')}</div>${list.length > shown ? '<p><button class="main" id="more">Mostrar mais</button></p>' : ''}`
    $('#more')?.addEventListener('click', () => { shown += 240; draw() })
  }
  view.querySelectorAll('[data-f]').forEach(e => e.addEventListener('input', () => { filter[e.dataset.f] = e.value; shown = 120; draw() }))
  view.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { filter.tab = b.dataset.tab; cartas() })
  $('#sort').onchange = e => { filter.sort = e.target.value; draw() }
  $('#find').onclick = e => { const f = $('#filters'); f.hidden = !f.hidden; $('#find').setAttribute('aria-expanded', !f.hidden); if (!f.hidden) { scrollTo(0, 0); f.querySelector('input').focus() } }
  let timer, held
  const list = $('#list')
  list.addEventListener('pointerdown', e => { const b = e.target.closest('[data-id]'); held = false; if (b) timer = setTimeout(() => { held = true; location.hash = `#/carta/${b.dataset.id}` }, 500) })
  for (const x of ['pointerup', 'pointercancel', 'pointerleave', 'pointermove']) list.addEventListener(x, e => { if (x !== 'pointermove' || Math.abs(e.movementY) > 4) clearTimeout(timer) })
  list.addEventListener('contextmenu', e => e.preventDefault())
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-id]')
    if (!b || held) return
    const c = byId.get(+b.dataset.id)
    if (own[c.id]) delete own[c.id]; else own[c.id] = { form: 'base', dupes: 0 }
    saveOwn(); b.classList.toggle('off', !own[c.id]); b.setAttribute('aria-pressed', !!own[c.id]); b.innerHTML = pic(c, art(c)) + state(c)
  })
  $('#read').onclick = $('#read2').onclick = () => phone?.gravar ? location.hash = '#/captar' : $('#shots').click()
  $('#shots').onchange = e => { if (e.target.files.length) readShots([...e.target.files]) }
  $('#exp').onclick = () => { if (phone) return phone.guardar('dokkan-box.json', JSON.stringify(own)); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(own)], { type: 'application/json' })); a.download = 'dokkan-box.json'; a.click(); URL.revokeObjectURL(a.href) }
  $('#imp').onclick = () => $('#file').click()
  $('#file').onchange = async e => {
    try {
      const x = JSON.parse(await e.target.files[0].text()), ok = Object.entries(x).filter(([i, v]) => byId.has(+i) && FORM[v?.form])
      if (!ok.length) throw 0
      if (confirm(`Substituir a tua box atual (${Object.keys(own).length} cartas) pela cópia (${ok.length} cartas)?`)) { own = Object.fromEntries(ok.map(([i, v]) => [i, { form: v.form, dupes: Math.min(4, Math.max(0, +v.dupes || 0)), ...(v.todo ? { todo: true, step: Math.max(0, +v.step || 0) } : {}) }])); saveOwn(); draw() }
    } catch { alert('Este ficheiro não é uma cópia da box. A tua box não foi alterada.') }
  }
  draw()
}

// Dá as imagens de um vídeo, já com a largura certa. see devolve o salto até à próxima (em segundos), null para tentar mais perto ou false para parar.
async function frames(file, see) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(file) })
  const on = (name, act) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('o vídeo não responde')), 15000); v.addEventListener(name, () => { clearTimeout(t); ok() }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(v.error ?? new Error('vídeo')) }, { once: true }); act?.() })
  try {
    await on('loadeddata', () => v.load())
    // Algumas gravações não trazem a duração: só se sabe depois de saltar para o fim.
    if (!isFinite(v.duration)) { await on('seeked', () => { v.currentTime = 1e7 }) }
    const end = isFinite(v.duration) ? v.duration : v.currentTime, cv = document.createElement('canvas')
    cv.width = WIDTH; cv.height = Math.round(v.videoHeight * WIDTH / v.videoWidth)
    const g = cv.getContext('2d', { willReadFrequently: true })
    for (let t = 0, gap = 0.1; t < end;) {
      await on('seeked', () => { v.currentTime = t + 0.001 })
      g.drawImage(v, 0, 0, cv.width, cv.height)
      const next = await see(g.getImageData(0, 0, cv.width, cv.height), t / end, gap)
      if (next === false) return
      if (next === null) { t += 0.1 - gap; gap = 0.1 } else { gap = next; t += gap }
    }
  } finally { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load() }
}

// Reconhece as cartas nos prints e pede confirmação antes de mexer na box.
// Quem partilha mais links com esta carta (ou com estes links), dentro da tua box.
function partners(links, c) {
  const list = db.cards.filter(x => own[x.id] && x !== c && (!c || x.same !== c.same)).map(x => ({ x, l: links.filter(i => x.links.includes(i)) })).filter(p => p.l.length > 1).sort((a, b) => b.l.length - a.l.length || ORDER[a.x.r] - ORDER[b.x.r]).slice(0, 6)
  return list.length ? `<h3>Quem liga melhor na tua box</h3>${list.map(({ x, l }) => `<a class="box row" href="#/carta/${x.id}"><div style="flex:0 0 56px">${pic(x, art(x))}</div><div><b>${esc(x.name)}</b> <span class="dim">${l.length} links</span><div class="dim">${l.map(i => esc(names.links.get(i)?.[0])).join(' · ')}</div></div></a>`).join('')}` : ''
}

// ---- captar o ecrã: links de uma carta ou a box. Na app Android tira o print sozinho; no site escolhe-se um print. ----
const phone = window.Telemovel
let boxShots = [], cardIndex, stageIndex
function captar() {
  const on = phone?.estado() === 'ligado', print = !!phone?.print
  view.innerHTML = `<p>${phone ? 'Põe o jogo no ecrã que queres ler, abre a bola e carrega em "Captar".' : 'Escolhe um print do jogo.'} Leio três coisas: <b>os links de uma carta</b> (com o nome dela à vista), <b>um evento</b> (abre a melhor equipa) e <b>a tua box</b> (ecrã Character Growth, separador Training).</p>
    ${print ? `<button class="main" id="cap">📷 Captar</button><p class="dim">Tira um só print, lê-o e deita-o fora, sem partilhar o ecrã. ${phone.print() === 'sim' ? 'Atalho: mantém o dedo na bola.' : 'Na primeira vez, o Android pede uma autorização.'}</p>` : ''}${phone?.gravar ? '<button class="main" id="rec">🎬 Ler a box a deslizar</button><p class="dim">Abre a box no jogo antes de carregares. Depois desliza a lista devagar até ao fim e toca na bola para acabar. Só isto precisa da partilha do ecrã, que se desliga no fim.</p>' : phone ? '<p class="dim">Há uma versão nova da app: tira só um print e lê a box enquanto deslizas a lista.</p>' : ''}${print ? '' : phone ? `<div class="bar"><button id="sw" role="switch" aria-checked="${on}">Captura: ${on ? 'ligada ✓' : 'desligada'}</button><button class="main" id="cap" ${on ? '' : 'disabled'}>📷 Captar</button></div>` : '<div class="bar"><button class="main" id="cap">📷 Escolher print</button><input id="file" type="file" accept="image/*" multiple hidden></div>'}<div id="out" role="status"></div><p class="dim">As imagens são lidas no telemóvel e não são enviadas para lado nenhum.</p>${phone ? '<p class="dim">Quando o Android perguntar o que partilhar, escolhe "Uma única app" e depois o Dokkan: assim só o jogo é lido.</p><p><button id="shut">Fechar a bola</button></p>' : ''}`
  $('#rec')?.addEventListener('click', () => phone.gravar())
  if (phone) { if ($('#sw')) $('#sw').onclick = () => on ? phone.desligar() : phone.ligar(); $('#cap').onclick = () => { if (!print || phone.print() === 'sim') $('#out').innerHTML = '<p class="empty">A captar…</p>'; phone.captar() }; $('#shut').onclick = () => phone.fechar() }
  else { $('#cap').onclick = () => $('#file').click(); $('#file').onchange = e => look([...e.target.files]) }
  if (boxShots.length) showShots()
}
// Chamadas pela app Android: a imagem captada (ou null, com o motivo) e a mudança de estado da captura.
window.telemovelImagem = async (data, why) => { if (!$('#cap')) { location.hash = '#/captar'; await new Promise(r => setTimeout(r, 100)) } if (!data) { const o = $('#out'); if (o) o.innerHTML = `<p class="empty">${esc(why)}</p>`; return } const r = await fetch(data).catch(() => null); if (!r?.ok) { $('#out').innerHTML = '<p class="empty">Perdi a gravação. Tenta outra vez.</p>'; return } const b = await r.blob(); b.type.startsWith('video/') ? readShots([new File([b], 'gravação', { type: b.type })]) : look([new File([b], 'ecrã', { type: 'image/jpeg' })]) }
window.telemovelEstado = () => { if (/^#\/captar/.test(location.hash) && $('#cap')) captar() }
function showShots() {
  $('#out').innerHTML = `<div class="box"><b>${boxShots.length} ${boxShots.length === 1 ? 'ecrã' : 'ecrãs'} da box</b><p class="dim">Desliza a lista no jogo e capta outra vez até ao fim. Depois atualiza.</p><div class="bar"><button class="main" id="update">Atualizar a minha box</button><button id="clear">Limpar</button></div></div>`
  $('#update').onclick = () => { const f = boxShots; boxShots = []; readShots(f) }
  $('#clear').onclick = () => { boxShots = []; captar() }
}
async function look(files) {
  if (!files.length) return
  if (!$('#cap')) captar()
  const out = $('#out'), say = t => { out.innerHTML = `<p class="empty">${esc(t)}</p>` }, rest = []
  say('A ler o ecrã…')
  try {
    const data = await (await fetch('data/retratos.json')).json(), px = Uint8Array.from(atob(data.px), c => c.charCodeAt(0)), count = data.ids.length
    for (const f of files) {
      const im = await pixels(f), y0 = findRows(im, px, count)
      let good = 0
      for (let k = 0; k < 10; k++) if (sure(readCell(im, px, count, y0, Math.floor(k / 5), k % 5))) good++
      good >= 5 ? boxShots.push(f) : rest.push(f)
    }
    if (!rest.length) { if (out.isConnected) showShots(); return }
    // Quatro linhas por zona: o título e o nome aparecem em linhas separadas.
    cardIndex ??= index(db.cards.map(c => ({ kind: 'carta', id: c.id, text: `${c.title} ${c.name}` })))
    const text = (await readText(rest, say, true)).join('\n').replace(/\bLv\W*\d+(?:\s*\/\s*\d+)?/gi, ''), found = match(cardIndex, text, { min: 0.72, most: 3 }).map(h => byId.get(h.id)), links = linksIn(db.links, text)
    stageIndex ??= index(db.events.flatMap(a => [{ kind: 'evento', id: a.id, text: a.name }, ...a.quests.map(q => ({ kind: 'fase', id: q.id, text: q.name }))]))
    const hits = found.length ? [] : match(stageIndex, text, { min: 0.88 }).flatMap(h => [h, ...h.same]), areas = hits.filter(h => h.kind === 'evento').map(h => h.id), named = new Set(hits.filter(h => h.kind === 'fase').map(h => h.id))
    // Com o evento e a fase à vista, só essa fase; só com o evento, todas as fases dele.
    const near = db.events.map(a => ({ a, q: a.quests.filter(q => named.has(q.id) && (!areas.length || areas.includes(a.id))) })), stagesSeen = near.some(x => x.q.length) ? near.filter(x => x.q.length) : near.filter(x => areas.includes(x.a.id)).map(x => ({ a: x.a, q: x.a.quests }))
    if (!out.isConnected) return
    const table = l => `<table>${l.map(i => names.links.get(i)).filter(Boolean).map(x => `<tr><td>${esc(x[0])}</td><td>${esc(linkText(x[1]))}</td></tr>`).join('')}</table>`, level = `<h3>Links (nível ${linkLevel()})</h3>`
    out.innerHTML = found.length ? found.map(c => `<a class="box row" href="#/carta/${c.id}"><div style="flex:0 0 64px">${pic(c)}</div><div><b>${esc(c.name)}</b><div class="dim">${esc(c.title)}</div><div class="dim">${own[c.id] ? '✓ Tens esta carta' : 'Não tens esta carta'}</div></div></a>${level}${table(c.links)}${partners(c.links, c)}`).join('')
      : stagesSeen.length ? stagesSeen.slice(0, 4).map(({ a, q }) => `<h3>${esc(a.name)}</h3>${q.slice(0, 40).map(q => `<a class="box" href="#/equipa/fase/${q.id}"><b>${esc(q.name)}</b> <span class="dim">${esc(q.diff)}</span></a>`).join('')}`).join('')
      : links.length ? `<p>Não reconheci o nome da carta, mas li estes links:</p>${level}${table(links)}${partners(links)}` : '<p class="empty">Não encontrei uma carta, um evento nem a box neste ecrã. Confirma que o nome está bem visível.</p>'
    if (boxShots.length) out.insertAdjacentHTML('beforeend', `<p class="dim">${boxShots.length} ecrãs da box continuam guardados: capta outro ou abre de novo esta página para atualizar.</p>`)
  } catch (e) { console.error(e); if (out.isConnected) say('Não consegui ler o ecrã. Na primeira vez é precisa internet. Tenta outra vez.') }
}
async function pixels(f) {
  const b = await createImageBitmap(f), cv = document.createElement('canvas')
  cv.width = WIDTH; cv.height = Math.round(b.height * WIDTH / b.width)
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, cv.width, cv.height)
  return g.getImageData(0, 0, cv.width, cv.height)
}
async function readShots(files) {
  $('#mid').innerHTML = $('#tools').innerHTML = ''
  const pause = () => new Promise(r => setTimeout(r)), found = new Map(), odd = []
  view.innerHTML = '<p class="empty" id="step" role="status">A preparar…</p>'
  const step = $('#step'), data = await fetch('data/retratos.json').then(r => r.ok ? r.json() : null).catch(() => null)
  if (!data) { step.textContent = 'Não consegui carregar os retratos. Verifica a internet e tenta outra vez.'; return }
  const px = Uint8Array.from(atob(data.px), c => c.charCodeAt(0)), count = data.ids.length, who = new Map()
  // O desenho diz a etapa. Quando não muda ao evoluir (SSR e SR), conta a mais baixa e a carta fica por evoluir.
  for (const c of db.cards) {
    const l = stages(c), last = l.indexOf(c.img)
    for (const [i, step, final] of [[c.img, Math.max(0, last), last < 0 || last === l.length - 1], ...l.map((i, k) => [i, l.indexOf(i), false]).filter(x => x[0] !== c.img)]) if (!who.has(i) || i === c.img) who.set(i, { c, step, final })
  }
  // Já na forma final: está pronta, mesmo por treinar.
  const keep = r => {
    const hit = who.get(data.ids[r.i])
    if (!hit) return
    const was = found.get(hit.c.id)
    found.set(hit.c.id, { c: hit.c, final: hit.final || !!was?.final, step: Math.max(hit.step, was?.step ?? 0) })
  }
  for (const [n, f] of files.entries()) {
    if (f.type.startsWith('video/')) {
      const run = follow(px, count)
      let kept = 0
      try {
        await frames(f, async (im, part, gap) => {
          const moved = run.feed(im, gap <= 0.1)
          if (moved === null) return null
          for (; kept < run.cells.length; kept++) keep(run.cells[kept])
          step.textContent = `A ler o vídeo: ${Math.round(part * 100)}% · ${found.size} cartas encontradas`; await pause()
          return step.isConnected && Math.min(0.4, Math.max(0.1, gap * 300 / Math.max(moved, 1))) // cerca de 300 px por salto
        })
      } catch (e) { console.error(e); odd.push(`${f.name}: não consegui ler o vídeo até ao fim`) }
      if (!step.isConnected) return
      run.end()
      if (!run.cells.length) odd.push(`${f.name}: não encontrei a box neste vídeo`)
      if (run.lost) odd.push(`${f.name}: em ${run.lost} momento${run.lost > 1 ? 's' : ''} a lista andou depressa demais e podem faltar cartas. Grava outra vez mais devagar, que estas ficam guardadas`)
      if (run.unread) odd.push(`${f.name}: ${run.unread} carta${run.unread > 1 ? 's' : ''} que não consegui reconhecer`)
      continue
    }
    let im
    try { im = await pixels(f) } catch { odd.push(`${f.name}: não consegui abrir a imagem`); continue }
    step.textContent = `A ler o print ${n + 1} de ${files.length}…`; await pause()
    const y0 = findRows(im, px, count)
    let good = 0
    for (let k = 0; k < 25; k++) {
      const r = readCell(im, px, count, y0, Math.floor(k / 5), k % 5)
      if (k % 5 === 4) { step.textContent = `Print ${n + 1} de ${files.length} · ${found.size} cartas encontradas`; await pause() }
      if (!step.isConnected) return
      if (!sure(r)) continue
      good++; keep(r)
    }
    if (good < 5) odd.push(`${f.name}: só reconheci ${good} cartas`)
  }
  const all = [...found.values()], fresh = all.filter(x => !own[x.c.id]), up = all.filter(x => x.final && own[x.c.id]?.todo), down = all.filter(x => !x.final && own[x.c.id] && !own[x.c.id].todo)
  // Só com a box quase toda lida se pode dizer que não há outra cópia já evoluída; com poucos prints, decide o utilizador.
  const box = (x, on) => `<label class="unit">${pic(x.c, x.final ? x.c.img : art(x.c, { todo: true, step: x.step }))}${x.final ? lv('EVOLUÍDA', 'ok') : lv('⬆ EVOLUIR', 'up')}<span>${esc(x.c.name)}</span><input type="checkbox" value="${x.c.id}" ${on ? 'checked' : ''}></label>`
  view.innerHTML = `<h2>${all.length} cartas reconhecidas</h2><p>${fresh.length} são novas na ${esc(current().name)} e ${all.length - fresh.length} já lá estavam${up.length ? `, ${up.length === 1 ? 'uma delas agora evoluída' : `${up.length} delas agora evoluídas`}` : ''}. Nada é apagado.</p>
    <p class="dim">Já evoluídas: ${all.filter(x => x.final).length}. Entram nas equipas, mesmo por treinar. As outras ficam de fora até as evoluíres.</p>
    ${odd.length ? `<div class="box"><b>A confirmar</b>${odd.map(o => `<div class="dim">${esc(o)}</div>`).join('')}<div class="dim">Usa o ecrã Character Growth, no separador Training, sem cortar a imagem.</div></div>` : ''}
    ${down.length ? `<h3>Não parecem evoluídas</h3><p class="dim">Estavam marcadas como evoluídas, mas aqui aparecem por evoluir. Deixa o visto só nas que ainda não evoluíste. Se tens duas cópias e uma já está evoluída, tira-o.</p><div class="grid" id="down">${down.map(x => box(x, all.length > Object.keys(own).length * 0.9)).join('')}</div>` : ''}
    ${fresh.length ? `<h3>Cartas novas</h3><p class="dim">Tira o visto às que estiverem erradas. A seta ⬆ indica as que ainda tens por evoluir.</p><div class="grid" id="new">${fresh.map(x => box(x, true)).join('')}</div>` : ''}
    <p>${all.length ? `<button class="main" id="keep">Guardar na ${esc(current().name)}</button>` : ''}</p><p><button id="drop">Cancelar</button></p>`
  scrollTo(0, 0)
  $('#drop').onclick = cartas
  if (all.length) $('#keep').onclick = () => {
    const ids = q => new Set([...view.querySelectorAll(q)].map(e => +e.value)), wrong = ids('#new input:not(:checked)')
    for (const x of fresh) if (!wrong.has(x.c.id)) own[x.c.id] = { form: 'base', dupes: 0, ...(x.final ? {} : { todo: true, step: x.step }) }
    for (const x of up) { delete own[x.c.id].todo; delete own[x.c.id].step }
    const lower = ids('#down input:checked')
    for (const x of down) if (lower.has(x.c.id)) own[x.c.id] = { form: 'base', dupes: own[x.c.id].dupes ?? 0, todo: true, step: x.step }
    // O que o utilizador já marcou à mão pode estar à frente do que o desenho mostra.
    for (const x of all) { const o = own[x.c.id]; if (o?.todo && !x.final) o.step = Math.max(o.step ?? 0, x.step) }
    saveOwn(); cartas()
  }
}

const HIPO = { add: 'Ataque adicional', crit: 'Crítico', dodge: 'Esquiva' }
const bestPath = (c, form) => potential(unit(c, { form, dupes: 4 }, names))
function potencial(c, form) {
  const p = bestPath(c, form)
  return `<h3>Melhor potencial e orbs</h3><ol>${p.order.map((k, i) => `<li>${i ? HIPO[k] : `<b>${HIPO[k]}</b>`}</li>`).join('')}</ol>
    <p>${p.why.length ? `Porquê: ${p.why.join('; ')}.` : 'A passiva não favorece claramente nenhum caminho, por isso vale a ordem mais segura.'}</p>
    <p><b>Skill orbs:</b> ${HIPO[p.order[0]]} + ${p.stat} nos três espaços. Se te faltarem, usa ${HIPO[p.order[1]]} + ${p.stat}.</p><p class="dim">Sugestão calculada a partir da passiva e do super ataque desta forma da carta.</p>`
}

let medalMap // construído na primeira carta aberta
// "Goku [Rainbow]" → "Goku [Arco-íris]", só para mostrar.
const medal = n => n.replace(/\[(Bronze|Silver|Gold|Rainbow)\]/, (_, k) => `[${{ Bronze: 'Bronze', Silver: 'Prata', Gold: 'Ouro', Rainbow: 'Arco-íris' }[k]}]`)
function medalhas(c) {
  const list = steps(c.path)
  if (!list.length) return ''
  medalMap ??= sources(db.events, db.zb, db.missions)
  const p = verdicts(), o = own[c.id], done = progress(list, c, o)
  // Cartas a completar antes, quando o combate ainda não passa com as que estão prontas.
  const first = key => {
    const team = p?.now[key]?.[0] !== 'passa' && p?.steps.find(x => x.wins.includes(key))?.team
    const need = team ? [...new Set(team)].filter(i => own[i] && undone(byId.get(i), own[i])) : []
    return need.length && !need.includes(c.id) ? `<details><summary>Completa antes ${need.length === 1 ? 'esta carta' : `estas ${need.length} cartas`}</summary><div class="grid">${need.map(i => card(byId.get(i), '⬆ EVOLUIR', art(byId.get(i)))).join('')}</div></details>` : ''
  }
  const fight = (s, i) => { const v = p?.now[s.key]?.[0]; return `<a class="box" href="#/equipa/${s.key}/${c.id}/${i}"><b>${esc(s.name)}</b> <span class="dim">${esc(s.diff ?? '')}</span><div class="dim">${s.gives.map(([n, l]) => esc(medal(n)) + (l ? ` a partir do nível ${l}` : '')).join(' · ')}</div>${beaten(s.key) ? '<span class="v passa">✓ Já passaste</span>' : v ? `<span class="v ${v}">${VERDICT[v]}</span>` : ''}<div style="color:var(--accent)">Ver a equipa para passar ›</div></a>${first(s.key)}` }
  return `<details class="box" ${o && done < list.length ? 'open' : ''}><summary><b>🏅 Medalhas para evoluir</b> <span class="dim">${done < list.length ? `passo ${done + 1} de ${list.length}` : 'tudo feito'}</span></summary>
    <p class="dim">Segue os passos por ordem. A equipa de cada um só usa cartas que já tens prontas, e esta carta como estará nessa altura.</p>${p || !o ? '' : '<p><a style="color:var(--accent)" href="#/plano">Calcular com a box de hoje o que já passas ›</a></p>'}${list.map((x, i) => {
    const { list: at, main: few, lost } = where(x, medalMap, c.id), top = Math.max(few, Math.min(3, at.length)), main = at.slice(0, top), rest = at.slice(top, top + 20)
    const other = ['z', 'dokkan'].includes(x.kind) && x.id !== c.id && i >= list.findLastIndex(y => y.id === c.id) + 1
    return `<details ${i === done ? 'open' : ''}><summary><b>${i < done ? '✓' : `${i + 1}.`} ${x.name}</b> <span class="dim">${i < done ? 'feito' : i === done ? 'agora' : 'depois'}${x.to ? ` · ${esc(x.to)}` : ''}</span></summary>${x.medals.length ? `<div class="chips">${x.medals.map(([n, k]) => `<span>${esc(medal(n))} <b>×${k}</b></span>`).join('')}</div>` : '<p class="dim">Não precisa de medalhas.</p>'}
      ${main.map(s => fight(s, i)).join('')}${rest.length ? `<details><summary>Mais ${at.length - top} sítio${at.length - top > 1 ? 's' : ''}</summary>${rest.map(s => fight(s, i)).join('')}${at.length > top + 20 ? `<p class="dim">e mais ${at.length - top - 20}</p>` : ''}</details>` : ''}
      ${lost.length ? `<p class="dim">Sem combate nem missão na fonte neste momento: ${lost.map(n => esc(medal(n))).join(', ')}. Pode ser de um evento que já saiu, de um torneio ou de uma loja do jogo.</p>` : ''}
      ${other ? (byId.has(x.id) ? `<p><a style="color:var(--accent)" href="#/carta/${x.id}">Ver a carta evoluída ›</a></p>` : '') : o && i === done ? `<button class="main" data-step="${i + 1}">✓ Já fiz este passo</button>` : o && i === done - 1 ? `<button data-step="${i}">Anular este passo</button>` : ''}</details>`
  }).join('')}</details>`
}

function carta(id) {
  const c = byId.get(+id)
  if (!c) return missing()
  let form = own[id]?.form ?? forms(c).at(-1)
  const draw = () => {
    const f = { ...c.base, ...(form !== 'base' ? c.eza : null), ...(form === 'seza' ? c.seza : null) }, s = k => (form !== 'base' && c.st[k].eza) || c.st[k].max
    view.innerHTML = `<div class="row"><div style="flex:0 0 96px">${pic(c, art(c))}</div><div>${own[id]?.todo ? '<span class="v arriscado">⬆ Ainda por evoluir</span><br><span class="dim">Vai ser:</span><br>' : ''}<b>${esc(c.title)}</b><br>${esc(c.name)}<br><span class="dim">${c.r} · ${c.cl} ${c.ty} · custo ${c.cost}</span></div></div>
    <button class="main" id="own" style="margin:12px 0">${own[id] ? '✓ Tenho esta carta (tocar para retirar)' : 'Tenho esta carta, já evoluída'}</button>${own[id] || stages(c).length < 2 ? '' : '<button id="raw" style="width:100%;margin-bottom:12px">Tenho, mas por evoluir</button>'}
    ${forms(c).length > 1 ? `<div class="seg" role="group" aria-label="Evolução">${forms(c).map(x => `<button data-form="${x}" aria-pressed="${x === form}">${FORM[x]}</button>`).join('')}</div>` : ''}
    ${['UR', 'LR'].includes(c.r) ? `<a class="box" href="#/equipa/carta/${c.id}"><b>🏆 Melhor equipa para esta carta</b><div class="dim">Com todas as cartas do jogo ou só com a tua box</div></a>` : ''}
    ${medalhas(c)}
    ${superAtaque(c)}
    ${own[id] ? `<label class="box row"><span>Por evoluir<span class="dim" style="display:block">Fica fora das equipas até a evoluíres. Se só falta treinar, tira o visto.</span></span><input id="todo" type="checkbox" ${own[id].todo ? 'checked' : ''}></label><div class="dim">Potencial (cópias)</div><div class="seg" role="group" aria-label="Potencial">${DUPES.map((d, i) => `<button data-d="${i}" aria-pressed="${own[id].dupes === i}">${d}</button>`).join('')}</div>` : ''}
    <table><tr><th>Nível máximo</th><th>HP</th><th>ATK</th><th>DEF</th></tr><tr><td>${FORM[form]}</td><td>${s('hp')}</td><td>${s('atk')}</td><td>${s('def')}</td></tr></table>
    <h3>Líder</h3><div>${esc(tr(f.leader))}</div><h3>Super ataques</h3>${(f.sa ?? []).map(x => `<p><b>${esc(x.n)}</b> <span class="dim">${esc(x.ki)}</span><br><span class="pre">${esc(tr(x.d))}</span></p>`).join('')}
    <h3>Passiva: ${esc(f.pn)}</h3><div class="pre">${text(f.pd)}</div>${f.active ? `<h3>Active Skill</h3><div class="pre">${text(f.active)}</div>` : ''}
    <details class="box"><summary><b>Ver mais</b> <span class="dim">potencial, links e categorias</span></summary>${Object.entries(c.other ?? {}).map(([k, v]) => `<details><summary>${esc(k)}</summary><div class="pre">${text(v)}</div></details>`).join('')}
    ${['UR', 'LR'].includes(c.r) ? potencial(c, form) : ''}
    <h3>Links</h3><div class="chips">${c.links.map(i => `<span>${esc(names.links.get(i)?.[0])}</span>`).join('')}</div><table><tr><th>Link</th><th>Nível 1</th><th>Nível 10</th></tr>${c.links.map(i => names.links.get(i)).filter(Boolean).map(l => `<tr><td>${esc(l[0])}</td><td>${esc(linkText(l[2]))}</td><td>${esc(linkText(l[3]))}</td></tr>`).join('')}</table>${partners(c.links, c)}
    <h3>Categorias</h3><div class="chips">${c.cats.map(i => `<span>${esc(names.cats.get(i))}</span>`).join('')}</div></details>
    <p><button id="lang">${english ? 'Ver em português' : 'Ver texto original (inglês)'}</button></p><p class="dim"><a style="color:inherit" href="https://dokkan.fyi/characters/${c.id}">Ver no DOKKAN.FYI</a></p>`
    $('#lang').onclick = () => { english = !english; localStorage.setItem('en', english ? '1' : '0'); draw() }
    $('#own').onclick = () => { if (own[id]) delete own[id]; else { form = 'base'; own[id] = { form, dupes: 0 } } saveOwn(); draw() }
    $('#raw')?.addEventListener('click', () => { form = 'base'; own[id] = { form, dupes: 0, todo: true, step: 0 }; saveOwn(); draw() })
    view.querySelectorAll('[data-form]').forEach(b => b.onclick = () => { form = b.dataset.form; if (own[id]) { own[id].form = form; saveOwn() } draw() })
    $('#todo')?.addEventListener('change', e => { if (e.target.checked) own[id].todo = true; else delete own[id].todo; saveOwn(); draw() })
    view.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { own[id] = advance(steps(c.path), c, own[id], +b.dataset.step); form = own[id].form; saveOwn(); draw() })
    view.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { own[id].dupes = +b.dataset.d; saveOwn(); draw() })
  }
  draw()
}

const zEnemy = z => [z.senemy ?? z.enemy].filter(Boolean)
const left = d => { const h = (new Date(d.includes('T') ? d : d.replace(' ', 'T') + 'Z') - Date.now()) / 36e5; return h < 0 ? null : h < 48 ? `acaba em ${Math.max(1, Math.round(h))} h` : `acaba em ${Math.round(h / 24)} dias` }
const day = d => new Date(d.includes('T') ? d : d.replace(' ', 'T') + 'Z').toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })
// Missão em poucas palavras; sem tradução segura, fica o texto do jogo.
function short(m) {
  const t = m.d || m.n, k = v => (+v).toLocaleString('pt-PT'), need = requirements(t, names, m.ch), out = []
  const hit = t.match(/^Deal ([\d.]+) million/i), foes = t.match(/^Defeat (a total of )?(\d+)(?: or more)? (.+?) in /i), turns = t.match(/within (\d+) turns/i)
  if (hit) return `Dar ${k(hit[1])} milhões de dano num só ataque`
  if (foes) return `Derrotar ${foes[2]} ${foes[3]} ${foes[1] ? 'no total' : 'numa só tentativa'}`
  if (!/^Clear /i.test(t)) return mt(t)
  if (turns) out.push(`em ${turns[1]} turnos ou menos`)
  if (/without using any Support Items/i.test(t)) out.push('sem usar itens')
  const five = need.filter(r => r.both && r.n === 1)
  if (five.length === 5) out.push(`com os 5 tipos${five[0].cls[0] ? ' ' + five[0].cls[0] : ''}`)
  else for (const r of need) {
    if (r.ids.length) out.push(`com ${byId.get(r.ids[0])?.name ?? 'uma carta do evento'} na equipa`)
    else if (r.cats.length || r.types.length || r.cls.length) out.push(`com ${r.n} ${r.cats.length ? r.cats.map(c => `"${c}"`).join(' ou ') : [...r.cls, ...r.types].join(' ')}`)
    else return mt(t)
  }
  return out.length ? `Passar ${out.join(' e ')}` : / with | without | using /i.test(t) ? mt(t) : 'Passar a fase'
}

// Missões com prazo por fazer. blocks: juntas por fase, as que dá para fazer primeiro e, dessas, as que acabam mais cedo.
function urgent() {
  const blocks = new Map(), others = []
  for (const g of db.missions.filter(g => g.ends && left(g.ends))) for (const m of g.list) {
    const x = context('missao', m.id)
    if (!x?.key || x.noTeam) { if (!isDone(m.id)) others.push({ m, ends: g.ends }); continue }
    const k = `${x.key}|${g.ends}`
    if (!blocks.has(k)) blocks.set(k, { k, x, ends: g.ends, ms: [] })
    blocks.get(k).ms.push(m)
  }
  return { blocks: [...blocks.values()], others }
}
const chore = ({ k, x }, m) => {
  const t = m.d || m.n, diff = t.match(/\bon (SUPER \d|SUPER|Z-HARD|HARD|NORMAL)\b/)?.[1]
  // A fonte só tem os inimigos da dificuldade mais alta; nas outras, e nas de dano, não chega para dizer que não dá.
  return { id: m.id, block: k, phases: harder(x.phases, factor), need: x.rules.flatMap(r => requirements(r, names, r === x.rules.at(-1) ? m.ch : [])), ban: x.rules.flatMap(r => [...(banned(r) ?? [])]), limit: +(t.match(/within (\d+) turns/i)?.[1] ?? 0), deal: /^Deal /i.test(t), loose: /any difficulty|even if you lose/i.test(t) || (!!diff && diff !== x.diff) }
}
const DO = { passa: ['passa', '✓ Passas'], arriscado: ['arriscado', '! Arriscado'], falha: ['falha', '✕ Ainda não'], cartas: ['falha', '✕ Faltam cartas'], sem: ['sem', '? Sem previsão'] }

const inBox = () => Object.entries(own).filter(([i]) => byId.has(+i)).map(([i, o]) => [byId.get(+i), o])
let quick = null // missões com prazo já calculadas, enquanto o resto do plano não acaba
// O plano da box refaz-se sozinho em segundo plano sempre que a box, os dados ou os registos mudam.
let worker, wait, progressText = '', broken = 0
const later = () => { clearTimeout(wait); wait = setTimeout(refresh, 2500) }
const say = t => { progressText = t; const el = $('#run'); if (el) el.textContent = t }
function refresh() {
  clearTimeout(wait)
  if (!byId) return
  const mine = inBox(), mark = stamp(), id = current().id
  if (worker?.mark === mark && worker.id === id) return
  worker?.terminate(); worker = null
  const p = verdicts()
  // Se a app fechou antes de testar as cartas grátis, só as volta a testar nos ecrãs que as mostram.
  if (mine.length < 6 || (p && (p.gifts || !/^#\/(plano|gratis|summons)/.test(location.hash))) || broken === mark) return
  const all = [...db.events.flatMap(a => a.quests.map(q => `fase/${q.id}`)), ...db.zb.flatMap(z => z.senemy ? [`z/${z.id}`, `zn/${z.id}`] : [`z/${z.id}`])]
  const fights = [...new Set(all)].map(key => ({ key, x: context(...key.split('/')) })).filter(f => f.x.phases.length).map(({ key, x }) => ({ key, phases: harder(x.phases, factor), need: x.rules.flatMap(r => requirements(r, names)), ban: x.rules.flatMap(r => [...(banned(r) ?? [])]) }))
  const w = worker = Object.assign(new Worker('js/calculo.js', { type: 'module' }), { mark, id })
  const text = p => `A testar a tua box contra ${fights.length} combates… ${p}%. Podes usar a app entretanto, mas não a feches.`
  say(text(0))
  w.onmessage = ({ data }) => {
    if (worker !== w) return
    if (data.soon) { quick = { mark, id, ...data.soon }; if (atHome()) inicio(); return }
    if (data.p) return say(text(Math.round(data.p * 90)))
    if (data.gifts) { w.terminate(); worker = null; if (plans[id]?.stamp !== mark) return; plans[id].gifts = data.gifts; localStorage.setItem('planos', JSON.stringify(plans)); if (/^#\/gratis/.test(location.hash)) gratis(); if (/^#\/summons/.test(location.hash)) summons(); const el = $('#free'); if (el) el.innerHTML = freeBox(verdicts()); return }
    plans[id] = { stamp: mark, ...data.out }; localStorage.setItem('planos', JSON.stringify(plans))
    if (/^#\/(plano|gastar|hoje|links)/.test(location.hash)) route()
    if (atHome()) inicio()
  }
  w.onerror = e => { console.error(e); w.terminate(); if (worker === w) worker = null; broken = mark; say('O cálculo falhou. Fecha a app, volta a abri-la e tenta outra vez.') }
  w.postMessage({ names, fights, gift: [...new Set([...wanted().filter(c => origin(c).length), ...db.extra.sum.flatMap(s => starsOf(s)).filter(c => ['UR', 'LR'].includes(c.r) && !own[c.id])])].map(c => [c, { form: forms(c).at(-1), dupes: 0, todo: true }]), list: urgent().blocks.filter(b => b.x.phases.length).flatMap(b => b.ms.map(m => chore(b, m))), ready: mine.filter(([, o]) => !o.todo), full: mine.map(([c, o]) => [c, maxed(c, o)]) })
}
const atHome = () => /^(#\/inicio)?$/.test(location.hash)

// Secções do Início que minimizam; ficam como o utilizador as deixou.
const folds = JSON.parse(localStorage.getItem('seccoes') ?? '{}')
const fold = (k, open = false) => `data-fold="${esc(k)}" ${folds[k] ?? open ? 'open' : ''}`
view.addEventListener('toggle', e => { const d = e.target; if (d.dataset.fold) { folds[d.dataset.fold] = d.open; localStorage.setItem('seccoes', JSON.stringify(folds)) } }, true)
const sect = (k, title, hint, body, open) => `<details class="box sect" ${fold(k, open)}><summary><h2>${title}</h2><span class="dim">${hint}</span></summary>${body}</details>`

// Ecrã inicial: primeiro as missões que acabam mais cedo, depois a próxima carta a evoluir. O resto fica em "Ver mais".
function inicio() {
  const p = verdicts(), id = current().id, few = inBox().length < 6, now = p ?? (quick?.mark === stamp() && quick.id === id ? quick : null)
  const can = m => now?.tasks[m.id]?.[0] ?? 'sem', rank = { passa: 3, arriscado: 2, sem: 1, falha: 0, cartas: 0 }
  const { blocks, others } = urgent(), todo = blocks.map(b => ({ ...b, ms: b.ms.filter(m => !isDone(m.id)) })).filter(b => b.ms.length).map(b => ({ ...b, top: Math.max(...b.ms.map(m => rank[can(m)])) }))
    .sort((a, b) => !!b.top - !!a.top || a.ends.localeCompare(b.ends) || b.top - a.top || b.ms.length - a.ms.length)
  const row = m => { const st = can(m), t = m.d || m.n, [cls, text] = st !== 'sem' || !now?.tasks[m.id] ? DO[st] : ['sem', /even if you lose/i.test(t) ? 'Conta mesmo que percas' : /^Deal /i.test(t) ? '⚡ Depende do dano' : '↓ Tenta numa dificuldade mais baixa']
    return `<div class="row task"><div><a href="#/equipa/missao/${m.id}">${esc(short(m))}</a> ${now ? `<span class="v ${cls}">${text}</span>` : ''}<div class="dim">${m.rw.map(([n, k]) => esc(`${n} ×${k}`)).join(' · ')}</div></div><button data-did="${m.id}">Já fiz</button></div>` }
  const block = (b, first) => {
    const set = now?.sets[b.k]?.map(s => ({ ...s, n: s.ids.filter(i => b.ms.some(m => m.id === i)).length })).sort((x, y) => y.n - x.n)[0]
    // Primeiro as que esta equipa cumpre, depois as outras que passam.
    const worth = m => (set?.ids.includes(m.id) ? 10 : 0) + rank[can(m)], ms = b.ms.toSorted((x, y) => worth(y) - worth(x)), most = 3, show = ms.length <= most ? ms.length : first ? most : 0
    // Cartas a completar para as que ainda não passam; vai a sugestão que serve a mais missões.
    const ways = Object.values(Object.groupBy(ms.filter(m => now?.tasks[m.id]?.[1].length), m => now.tasks[m.id][1].join())).sort((x, y) => y.length - x.length)[0]
    return `<div${first ? '' : ' class="box"'}><b>${esc(b.x.stage)}</b><div><span class="v ${new Date(b.ends.replace(' ', 'T') + 'Z') - Date.now() < 3 * 864e5 ? 'falha' : 'arriscado'}">⏳ ${left(b.ends)}</span> <span class="dim">${b.ms.length} ${b.ms.length === 1 ? 'missão' : 'missões'} por fazer</span></div>
      ${set?.n ? `<p>${set.n > 1 ? `Esta equipa cumpre <b>${set.n} missões numa só partida</b>` : 'Equipa para cumprir uma das missões'}, em ${set.turns} turno${set.turns === 1 ? '' : 's'}:</p><div class="six">${set.team.map((i, j) => card(byId.get(i), j ? '' : 'LÍDER')).join('')}</div><p class="dim">Leva um amigo igual ao líder.</p>` : ''}
      ${ways ? `<p style="margin-bottom:4px">Completa ${now.tasks[ways[0].id][1].length === 1 ? 'esta carta' : 'estas cartas'} e deves conseguir <b>${ways.length === 1 ? 'mais uma missão' : `mais ${ways.length} destas missões`}</b>:</p><div class="grid">${now.tasks[ways[0].id][1].map(i => card(byId.get(i), '⬆ EVOLUIR', art(byId.get(i)))).join('')}</div>` : ''}
      ${ms.slice(0, show).map(row).join('')}${ms.length > show ? `<details ${fold('mais ' + b.k)}><summary>${show ? `Mais ${ms.length - show} missões` : `Ver as ${ms.length} missões`}</summary>${ms.slice(show).map(row).join('')}</details>` : ''}</div>`
  }
  const seq = p && !few ? order(p) : [], next = seq[0], ev = next?.at[0], box = inBox(), ready = box.filter(([, o]) => !o.todo), vs = p ? Object.values(p.now) : [], win = vs.filter(v => v[0] === 'passa').length
  const face = ready.find(([c]) => c.r === 'LR') ?? ready[0] ?? box[0], total = todo.reduce((a, b) => a + b.ms.length, others.length), fresh = [...db.cards].sort((a, b) => (b.rel.latest ?? '').localeCompare(a.rel.latest ?? '')).slice(0, 5)
  $('#mid').innerHTML = `<a class="side" href="#/missoes">${ico('target')}Missões${total ? `<u aria-label="${total} por fazer">${total}</u>` : ''}</a><a class="go" href="#/eventos">EVENTOS<small>o que consigo passar</small></a><a class="side" href="#/equipa/livre/0">${ico('cup')}Equipa livre</a>`
  view.innerHTML = `${phone ? '<a class="box" href="#/captar"><b>📷 Captar ecrã</b><div class="dim">Ler os links de uma carta, um evento ou a tua box</div></a>' : ''}<a class="me" href="#/contas">${face ? `<div>${pic(face[0], art(face[0]))}</div>` : ''}<div><b>${esc(current().name)}</b> <span class="dim">${Object.keys(own).length} cartas · ${ready.length} prontas</span>${p ? `<div class="hp"><i style="width:${vs.length ? win / vs.length * 100 : 0}%"></i></div><span class="dim">Passas ${win} de ${vs.length} combates</span>` : ''}</div></a>${few ? '<a class="box" href="#/cartas"><b>📷 Começa por marcar as tuas cartas</b><div class="dim">Com a tua box, digo-te o que consegues passar e com que equipa.</div></a>' : p ? '' : `<p class="dim" id="run" role="status">${esc(progressText || 'A preparar as previsões com a tua box…')}</p>`}
    ${few ? '' : '<div class="duo"><a class="box" href="#/hoje"><b>✅ O que faço hoje</b></a><a class="box" href="#/gastar"><b>💰 Onde gastar</b></a></div>'}
    ${sect('missoes', '⏳ Missões que acabam primeiro', todo.length ? `${left(todo[0].ends)} · ${todo[0].ms.length} por fazer` : 'nenhuma por fazer', (todo.length ? block(todo[0], true) : '<p>Não tens missões com prazo por fazer. 👏</p>') + `${todo.length > 1 || others.length ? `<details ${fold('outras')}><summary>Outras missões com prazo (${todo.slice(1).reduce((a, b) => a + b.ms.length, others.length)})</summary>${todo.slice(1).map(b => block(b)).join('')}${others.length ? `<div class="box"><b>Não dependem da equipa</b>${others.map(o => `<div class="row task"><div>${esc(o.m.d || o.m.n)}<div class="dim">${left(o.ends)}</div></div><button data-did="${o.m.id}">Já fiz</button></div>`).join('')}</div>` : ''}</details>` : ''}`, true)}
    ${next ? sect('carta', '⬆ Próxima carta a evoluir', esc(next.c.name), `<div class="row"><div style="flex:0 0 72px">${card(next.c, '', art(next.c))}</div><div><b>${next.step ? next.step.name : 'Sem passos com medalhas'}</b>${next.wins.length ? `<div class="dim">Com ela pronta, deves passar pelo menos mais ${next.wins.length} combate${next.wins.length === 1 ? '' : 's'}.</div>` : ''}</div></div>
      ${ev ? `<h3>Evento para as medalhas</h3><a class="box" style="margin:0" href="#/equipa/${ev.key}/${next.c.id}/${next.i}"><b>${esc(ev.name)}</b> <span class="dim">${esc(ev.diff ?? '')}</span><div style="color:var(--accent)">Ver a equipa para passar ›</div></a>` : ''}<p style="margin-bottom:0"><a style="color:var(--accent)" href="#/plano">Ver a sequência toda ›</a></p>`) : ''}
    ${sect('novas', '📰 Novidades', `cartas novas e EZA`, `<div class="grid box5">${fresh.map(c => card(c, { eza: 'EZA', seza: 'SEZA' }[c.rel.latest_type])).join('')}</div><p style="margin-bottom:0"><a style="color:var(--accent)" href="#/novidades">Ver banners e notícias ›</a></p>`)}
    ${seq.length ? sect('seq', '📋 A minha sequência', `${seq.length} cartas por evoluir`, `<div class="grid box5">${seq.slice(0, 5).map((x, i) => card(x.c, `${i + 1}.º`, art(x.c))).join('')}</div><p style="margin-bottom:0"><a style="color:var(--accent)" href="#/plano">Ver os passos e os eventos ›</a></p>`) : ''}`
  view.querySelectorAll('[data-did]').forEach(b => b.onclick = () => { setDone(+b.dataset.did, true); const y = scrollY; inicio(); scrollTo(0, y) })
}
const MORE = [['hoje', '✅ O que faço hoje', 'Lista curta, pelo que acaba primeiro'], ['gastar', '💰 Onde gastar', 'Medalhas, Kais, cópias, orbs e pedras'], ['links', '🔗 Treinar links', 'Equipas da tua box para subir os links'], ['eventos', '⚔️ Eventos', 'Todas as fases, com o que já passas'], ['clash', '🏟️ Ultimate Clash', 'Equipas para todos os inimigos, sem repetir cartas'], ['frontier', '🗺️ Dokkan Frontier', 'Dois grupos de 3 para cada nó'], ['dicas', '💡 Dicas dos eventos', 'Condições escondidas e truques para passar'], ['missoes', '🎯 Missões', 'Todas as missões do jogo'], ['plano', '🃏 A minha sequência', 'Que carta evoluir a seguir, e o que já passas'], ['gratis', '🎁 Cartas grátis', 'As que te faltam, onde se ganham e quais ajudam'], ['equipa/livre/0', '⚖️ Equipa livre', 'As melhores equipas da tua box, sem evento escolhido'], ['contas', '👥 As minhas contas', 'Mudar de conta ou criar outra'], ['summons', '🌟 Summons ativos', 'As cartas de cada um e se compensa para a tua box'], ['captar', '📷 Captar ecrã', 'Ler os links de uma carta, um evento ou a tua box'], ['novidades', '📰 Novidades', 'Cartas novas e notícias']].map(([h, n, d]) => `<a class="box" href="#/${h}"><b>${n}</b><div class="dim">${d}</div></a>`).join('')
function mais() { view.innerHTML = MORE }

// Previsões da box, ou null depois de mostrar o que falta para as ter.
function needPlan() {
  if (inBox().length < 6) { view.innerHTML = '<p class="empty">Marca pelo menos 6 cartas na tua box para eu a comparar com os eventos.</p><a class="box" href="#/cartas"><b>Ir marcar cartas</b></a>'; return null }
  const p = verdicts()
  if (!p) { refresh(); view.innerHTML = `<p class="empty" id="run" role="status">${esc(progressText)}</p>` }
  return p
}
function plano() { const p = needPlan(); if (p) showPlan(p) }

// As cartas prontas que entram em mais equipas das que passam, da mais usada para a menos.
const workers = p => inBox().filter(([c, o]) => ['UR', 'LR'].includes(c.r) && !o.todo && p.use[c.id]).map(([c]) => c).sort((a, b) => p.use[b.id] - p.use[a.id])
const farmed = c => farm(c, db.train.g[c.same].f, db.train.rates, i => db.formOf.get(i), places)
const isDrop = p => p.on === 2 && !p.shop
// Onde compensa gastar: medalhas nas cartas que dão combates novos, Kais só no que não se farma.
function gastar() {
  const p = needPlan()
  if (!p) return
  const seq = order(p), top = workers(p).filter(c => !marked('sa', c.id)).slice(0, 8), done = inBox().filter(([c]) => marked('sa', c.id)).map(([c]) => c)
  const row = c => {
    const l = db.train.g[c.same] ? farmed(c) : null, x = l?.find(x => x.at.some(isDrop)), shop = l?.find(x => x.on === 2), at = x?.at.find(isDrop), pot = bestPath(c, own[c.id].form)
    const rate = x => `${x.rates[0][1]}% por carta${x.rates.length > 1 ? `, ${x.rates.at(-1)[1]}% se a acordares` : ''}`, slow = x && x.rates.at(-1)[1] < 20
    const says = !l ? '<span class="v sem">Sem dados</span> A fonte não diz se o super se farma.' : x ? `<span class="v ${slow ? 'arriscado' : 'passa'}">${slow ? 'Farm lento' : 'Guarda os Kais'}</span> Farma-se com ${esc(x.c.name)} (${rate(x)}).${slow ? ' Se tiveres Kais de sobra, podes usá-los aqui.' : ''}${placeRow(at)}`
      : shop ? `<span class="v arriscado">Vê a loja primeiro</span> ${esc(shop.c.name)} sobe-o (${rate(shop)}).${placeRow(shop.at.find(p => p.on === 2))}` : l.some(x => x.on >= 0) ? '<span class="v arriscado">Podes esperar</span> Farma-se, mas agora não dá para repetir. Gasta Kais só se tiveres pressa.' : '<span class="v passa">Gasta Kais aqui</span> Não se farma com cartas grátis.'
    return `<div class="row task"><div style="flex:0 0 60px">${card(c, '', art(c)).replace(/<span>.*<\/span>/, '')}</div><div><b>${esc(c.name)}</b> <span class="dim">${c.r} ${c.ty} · na equipa de ${p.use[c.id]} dos combates que passas</span><div>${says}</div><div class="dim">Orbs e cópias: ${HIPO[pot.order[0]]}, depois ${HIPO[pot.order[1]]}</div></div><button data-sa="${c.id}">Super no máximo</button></div>`
  }
  view.innerHTML = `<h2>1. Medalhas</h2><p class="dim">As cartas da tua box a completar primeiro, pelos combates novos que dão.</p>${seq.slice(0, 3).map((x, i) => seqItem(x, i + 1)).join('') || '<p>Tens as cartas UR e LR todas completas.</p>'}${seq.length > 3 ? '<p><a style="color:var(--accent)" href="#/plano">Ver a sequência toda ›</a></p>' : ''}
    <h2>2. Kais, cópias e orbs</h2><p class="dim">As cartas prontas que mais entram nas tuas equipas. A app não sabe o nível do super: marca as que já tens no máximo.</p>${top.map(row).join('') || '<p>Nada por fazer aqui. 👏</p>'}${done.length ? `<details><summary>Marcadas no máximo (${done.length})</summary>${done.map(c => `<div class="row task"><div>${esc(c.name)} <span class="dim">${esc(c.title)}</span></div><button data-un="${c.id}">Anular</button></div>`).join('')}</details>` : ''}
    <h2>3. Dragon Stones</h2><a class="box" href="#/summons"><b>🌟 Comparar os summons ativos</b><div class="dim">E saber se é melhor guardar as pedras</div></a>`
  const on = (k, v) => view.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => { setMark('sa', +b.dataset[k], v); const y = scrollY; gastar(); scrollTo(0, y) })
  on('sa', true); on('un', false)
}

// Vistos da lista de hoje; amanhã começa vazia.
const ticks = () => { const t = JSON.parse(localStorage.getItem('hoje') ?? '{}'), day = new Date().toLocaleDateString('sv'); return t.day === day ? t : { day, done: [] } }
function hoje() {
  const p = needPlan()
  if (!p) return
  const id = current().id, done = ticks().done, list = [], add = (k, title, text, href, ids) => list.push({ k: `${id}|${k}`, title, text, href, ids })
  for (const b of urgent().blocks.sort((a, b) => a.ends.localeCompare(b.ends))) {
    if (list.length > 2) break
    const s = (p.sets[b.k] ?? []).map(s => s.ids.filter(i => !isDone(i))).sort((a, b) => b.length - a.length)[0]
    if (s?.length) add(`m${b.k}`, `⏳ ${b.x.stage}`, `Uma partida cumpre ${s.length === 1 ? 'uma missão' : `${s.length} missões`} · ${left(b.ends)}`, `#/equipa/missao/${s[0]}`, s)
  }
  const next = order(p)[0], ev = next?.at.find(s => p.now[s.key]?.[0] === 'passa')
  if (ev) add(`e${next.c.id}`, `⬆ Medalhas para ${next.c.name}`, ev.name, `#/equipa/${ev.key}/${next.c.id}/${next.i}`)
  for (const c of workers(p).filter(c => db.train.g[c.same] && !marked('sa', c.id)).slice(0, 20)) {
    const x = farmed(c).find(x => x.at.some(p => isDrop(p) && p.h))
    if (x) { const at = x.at.find(p => isDrop(p) && p.h); add(`s${c.id}`, `⚡ Super ataque de ${c.name}`, `Farmar ${x.c.name} em ${at.t}`, at.h); break }
  }
  const fresh = db.events.flatMap(a => a.quests.map(q => ({ a, q }))).find(({ q }) => p.now[`fase/${q.id}`]?.[0] === 'passa' && !beaten(`fase/${q.id}`))
  if (fresh) add(`f${fresh.q.id}`, `⚔️ ${fresh.a.name}`, `${fresh.q.name}: já deves passar. Se já passaste, regista-o na página do evento.`, `#/equipa/fase/${fresh.q.id}`)
  const c = clashNow(); if (c) add(`c${c.n}`, '🏟️ Ultimate Clash', c.to ? `Aberto até ${until(c.to)}` : 'Aberto agora', '#/clash')
  if (workers(p).some(c => !marked('links', c.id))) add('l', '🔗 Treinar links', 'Usa uma equipa de treino nas fases que repetires hoje', '#/links')
  const open = list.filter(x => !done.includes(x.k)), row = x => `<div class="row task"><div><a href="${x.href}"><b>${esc(x.title)}</b></a><div class="dim">${esc(x.text)}</div></div><button data-tick="${esc(x.k)}">${done.includes(x.k) ? 'Anular' : 'Feito'}</button></div>`
  view.innerHTML = `<p class="dim">Por ordem do que acaba primeiro. Os vistos desaparecem amanhã, menos os das missões, que ficam feitas.</p><div class="box">${open.map(row).join('') || '<p>Está tudo feito por hoje. 👏</p>'}</div>${list.length > open.length ? `<details><summary>Feito hoje (${list.length - open.length})</summary>${list.filter(x => done.includes(x.k)).map(row).join('')}</details>` : ''}`
  view.querySelectorAll('[data-tick]').forEach(b => b.onclick = () => {
    const x = list.find(x => x.k === b.dataset.tick), t = ticks()
    // As missões ficam mesmo feitas; as outras só contam por hoje.
    if (x.ids) x.ids.forEach(i => setDone(i, true)); else { t.done = t.done.includes(x.k) ? t.done.filter(k => k !== x.k) : [...t.done, x.k]; localStorage.setItem('hoje', JSON.stringify(t)) }
    hoje()
  })
}

// Equipas para subir os links: as cartas que mais usas, com quem partilha mais links com elas.
function links() {
  const p = needPlan()
  if (!p) return
  const all = inBox().filter(([c, o]) => ['UR', 'LR'].includes(c.r) && !o.todo).map(([c]) => c), max = all.filter(c => marked('links', c.id)), teams = []
  for (let pool = all.filter(c => !marked('links', c.id)); teams.length < 3;) { const t = training(pool, p.use); if (!t) break; teams.push(t); pool = pool.filter(c => !t.team.some(x => x.same === c.same)) }
  const spot = ['Rotação A', 'Rotação A', 'Rotação B', 'Rotação B', 'Flutuante', 'Flutuante']
  view.innerHTML = `<p>Cada link só pode subir quando acende, ou seja, quando a carta ao lado tem o mesmo. Estas equipas juntam as cartas que mais usas com as que partilham mais links com elas.</p><p class="dim">Joga-as em fases fáceis e troca a ordem das cartas para todas ficarem lado a lado. Leva um amigo com links parecidos aos do líder.</p>
    ${teams.map((t, n) => `<div class="box"><b>Equipa ${n + 1}</b><div class="six" style="grid-template-columns:repeat(6,1fr)">${t.team.map((c, i) => card(c, i ? '' : 'LÍDER', art(c))).join('')}</div>${t.team.map((c, i) => `<div class="row task"><div><b>${esc(c.name)}</b> <span class="dim">${spot[i]} · ${t.lit[i]} de ${c.links.length} links podem subir</span></div><button data-max="${c.id}">Já a 10</button></div>`).join('')}</div>`).join('') || '<p class="empty">Preciso de 6 cartas UR ou LR prontas e com links por subir.</p>'}
    ${teams.length && teams.length < 3 ? `<p class="dim">Tens ${all.length} cartas UR ou LR prontas. Quando evoluíres mais, faço mais equipas.</p>` : ''}
    ${max.length ? `<details><summary>Marcadas a nível 10 (${max.length})</summary>${max.map(c => `<div class="row task"><div>${esc(c.name)} <span class="dim">${esc(c.title)}</span></div><button data-un="${c.id}">Anular</button></div>`).join('')}</details>` : ''}`
  const on = (k, v) => view.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => { setMark('links', +b.dataset[k], v); const y = scrollY; links(); scrollTo(0, y) })
  on('max', true); on('un', false)
}
// Onde se ganha uma carta grátis: [{ t: texto, h: ligação, on }]. on: 2 dá para repetir agora, 1 só uma vez ou só às vezes, 0 fechado.
function places(c) {
  const f = db.from[c.id] ?? {}, soon = d => !d || new Date(d.replace(' ', 'T') + 'Z') > Date.now()
  const quests = (f.d ?? []).map(([id, diff, area, name, story]) => {
    const a = db.events.find(a => a.quests.some(q => q.id === id)), n = area ?? a?.name
    return { t: `${n}${name && name !== n ? `: ${name}` : ''} (${diff})`, h: a && `#/equipa/fase/${id}`, on: a || story ? 2 : 0, story }
  })
  return [...quests, ...(db.given.get(c.id) ?? []).slice(0, 2).map(m => ({ get t() { const x = context('missao', m.id)?.stage; const t = `Missão${x ? ` em ${x}` : ''}: ${short(m)}`; return t.length > 110 ? `${t.slice(0, 105).replace(/\s+\S*$/, '')}…` : t }, h: `#/equipa/missao/${m.id}`, on: 1, once: true })),
    ...(f.t ?? []).filter(x => soon(x[2])).sort((a, b) => a[1] - b[1]).slice(0, 1).map(([n, k]) => ({ t: `Troca na loja da Baba por ${k.toLocaleString('pt-PT')} × ${n}`, on: 2, shop: true })), ...(f.w ? [{ t: 'Prémio do World Tournament', on: 1 }] : [])].sort((a, b) => b.on - a.on)
}
const origin = c => places(c).filter(p => p.on)
const placeRow = p => `<div><span class="v ${['falha', 'arriscado', 'passa'][p.on]}">${p.on === 2 ? p.story ? 'Sempre aberto' : p.shop ? 'Na loja' : 'Aberto agora' : p.on ? p.once ? 'Uma vez' : 'Quando há torneio' : 'Fechado agora'}</span> ${p.h ? `<a href="${p.h}">${esc(p.t)}</a>` : esc(p.t)}</div>`
const RAR = ['N', 'R', 'SR', 'SSR', 'UR', 'LR']
// Super ataque: que cartas grátis o sobem, com que percentagem e onde se ganham.
function superAtaque(c) {
  const g = db.train.g[c.same]
  if (!['UR', 'LR'].includes(c.r)) return ''
  if (!g) return sect('sa', '⚡ Subir o super ataque', 'ainda sem dados', '<p class="dim">A fonte ainda não diz que cartas sobem o super ataque desta.</p>')
  const l = farmed(c), drops = x => x.at.some(isDrop), now = l.filter(x => x.on === 2).sort((a, b) => drops(b) - drops(a))
  const row = x => {
    const [r0, p0, drop] = x.rates[0], up = x.rates.slice(1)
    return `<div class="row task"><div style="flex:0 0 60px">${card(x.c, '', stages(x.c)[0]).replace(/<span>.*<\/span>/, '')}</div><div><b>${esc(x.c.name)}</b> <span class="dim">${x.c.ty}${x.c === c ? ' · cópia desta carta' : ''}</span><div><b style="color:var(--accent)">${p0}%</b> ${drop ? `como sai (${RAR[r0]})` : `acordada para ${RAR[r0]}`}${up.map(([r, p]) => ` · <b>${p}%</b> acordada para ${RAR[r]}`).join('')}</div>${x.at.filter(p => p.on === Math.max(0, x.on)).slice(0, 3).map(placeRow).join('') || '<div class="dim">A fonte não diz onde se ganha agora.</div>'}</div></div>`
  }
  const more = (t, l) => l.length ? `<details><summary>${t} (${l.length})</summary>${l.map(row).join('')}</details>` : ''
  return sect('sa', '⚡ Subir o super ataque', now.length ? `✓ farma-se agora com ${now.length} carta${now.length === 1 ? '' : 's'} grátis` : l.some(x => x.on === 0) ? 'farma-se, mas os eventos estão fechados' : l.length ? 'sem farm repetível agora' : 'não se farma com cartas grátis',
    `${now.slice(0, 3).map(row).join('')}${more('Mais cartas que se farmam agora', now.slice(3))}${more('Só uma vez ou só às vezes', l.filter(x => x.on === 1))}${more('Eventos fechados agora', l.filter(x => x.on === 0))}${more('Sem origem conhecida', l.filter(x => x.on < 0))}
    <p class="dim">${l.length ? 'A percentagem é a hipótese de cada carta usada no treino subir 1 nível. ' : ''}Em qualquer carta também servem o Elder Kai (100%) e o Elder Kai (Dozing) (30%).</p>`)
}
const starsOf = s => [...new Set((s.top ?? []).map(([id]) => db.formOf.get(id)).filter(Boolean))]
const wanted = () => db.cards.filter(c => c.free && ['UR', 'LR'].includes(c.r) && !own[c.id])
const giftRow = (c, g) => { const o = origin(c); return `<div class="row task"><div style="flex:0 0 60px">${card(c, '', stages(c)[0]).replace(/<span>.*<\/span>/, '')}</div><div><b>${esc(c.name)}</b> <span class="dim">${c.r} ${c.ty}</span>${g ? `<div style="color:var(--accent)">Com ela completa, passas mais ${g.wins.length} combate${g.wins.length === 1 ? '' : 's'} do que hoje</div>${g.only ? `<div class="dim">${g.only} desses não consegues só com as cartas da tua sequência.</div>` : ''}` : ''}${o.slice(0, 2).map(x => placeRow(x)).join('') || places(c).slice(0, 1).map(placeRow).join('') || '<div class="dim">A fonte não diz onde se ganha agora.</div>'}</div></div>` }
const freeBox = p => {
  if (!p.gifts) return '<p class="dim">A testar também as cartas grátis que te faltam…</p>'
  const free = p.gifts.filter(g => byId.get(g.id)?.free && !own[g.id])
  return sect('gratis', '🎁 Cartas grátis que te faltam', free.length ? `${free.length} ajudam a passar o que falta` : 'nenhuma dá combates novos', `${free.slice(0, 3).map(g => giftRow(byId.get(g.id), g)).join('')}<p style="margin-bottom:0"><a style="color:var(--accent)" href="#/gratis">Ver todas, também as que são só para a coleção ›</a></p>`, true)
}
function gratis() {
  if (inBox().length < 6) { view.innerHTML = '<p class="empty">Marca pelo menos 6 cartas na tua box para eu saber que cartas te faltam.</p><a class="box" href="#/cartas"><b>Ir marcar cartas</b></a>'; return }
  const p = verdicts()
  if (!p?.gifts) { refresh(); if (p) progressText = 'A testar as cartas grátis nas tuas equipas…'; view.innerHTML = `<p class="empty" id="run" role="status">${esc(progressText)}</p>`; return }
  const help = p.gifts.filter(g => byId.get(g.id)?.free && !own[g.id]), ids = new Set(help.map(g => g.id)), rest = wanted().filter(c => !ids.has(c.id)), can = rest.filter(c => origin(c).length), no = rest.filter(c => !origin(c).length)
  const part = (k, t, d, l, open) => l.length ? sect(k, t, `${l.length} carta${l.length === 1 ? '' : 's'}`, `<p class="dim">${d}</p>${l.join('')}`, open) : ''
  view.innerHTML = `<p class="dim">Cartas UR e LR que se ganham sem summons e que ainda não tens. Toca numa para ver as medalhas.</p>
    ${part('g1', '🎁 Ajudam a passar o que falta', 'Os números são por carta e repetem-se entre elas: não se somam.', help.map(g => giftRow(byId.get(g.id), g)), true) || '<p class="box">Nenhuma te dá combates novos. As da tua sequência ajudam mais.</p>'}
    ${part('g2', '📚 Só para a coleção', 'Sozinhas, dão à tua box menos de 5 combates novos, ou nenhum.', can.map(c => giftRow(c)))}
    ${part('g3', '🔒 Não se ganham agora', 'São grátis, mas o evento está fechado ou a fonte não diz onde se ganham.', no.map(c => giftRow(c)))}`
}

// Ordem por que compensa evoluir a box: { c, i, step, at, ok, wins, team }.
function order(p) {
  medalMap ??= sources(db.events, db.zb, db.missions)
  const list = inBox().filter(([c, o]) => ['UR', 'LR'].includes(c.r) && undone(c, o))
  return sequence(list, p.steps, k => beaten(k) || p.now[k]?.[0] === 'passa' ? 2 : p.now[k]?.[0] === 'falha' ? 0 : 1, medalMap)
}
const CAN = ['✕ Há um que não passas', '! Há um sem garantia', '✓ Passas todos']
const COLOR = ['falha', 'arriscado', 'passa']
const seqItem = (x, n) => `<details class="box" ${n === 1 ? 'open' : ''}><summary><b>${n}. ${esc(x.c.name)}</b> <span class="dim">${x.c.r} ${x.c.ty} · ${esc(x.c.title)}</span>${x.wins.length ? `<div style="color:var(--accent)">Com ela pronta, deves passar pelo menos mais ${x.wins.length} combate${x.wins.length === 1 ? '' : 's'}</div>` : x.goes ? `<div class="dim">Conta para os combates novos do n.º ${x.goes}</div>` : ''}</summary>
  <div class="row"><div style="flex:0 0 72px">${card(x.c, '', art(x.c))}</div><div style="flex:1"><b>${x.step ? `Agora: ${x.step.name}` : 'Sem passos com medalhas'}</b><div><span class="v ${COLOR[x.ok]}">${CAN[x.ok]}</span></div></div></div>
  ${x.at.map(s => `<a class="box" href="#/equipa/${s.key}/${x.c.id}/${x.i}"><b>${esc(s.name)}</b> <span class="dim">${esc(s.diff ?? '')}</span><div class="dim">${s.gives.map(([m, l]) => `${esc(medal(m))} ×${x.step.medals.find(y => y[0] === m)[1]}${l ? ` a partir do nível ${l}` : ''}`).join(' · ')}</div><div style="color:var(--accent)">Ver a equipa para passar ›</div></a>`).join('')}
  ${x.step && !x.at.length ? '<p class="dim">A fonte não diz onde se ganham estas medalhas.</p>' : ''}<p><a style="color:var(--accent)" href="#/carta/${x.c.id}">Ver todos os passos e marcar os feitos ›</a></p>
  ${x.wins.length ? `<details><summary>Ver a equipa e os combates novos</summary><div class="six">${x.team.map((c, j) => card(byId.get(c), j ? '' : 'LÍDER')).join('')}</div>${x.wins.slice(0, 30).map(k => `<a class="box" href="#/equipa/${k}">${esc(context(...k.split('/'))?.title ?? '')}</a>`).join('')}${x.wins.length > 30 ? `<p class="dim">e mais ${x.wins.length - 30}</p>` : ''}</details>` : ''}</details>`
function showPlan(p) {
  const seq = order(p), vs = Object.entries(p.now), n = f => vs.filter(([, v]) => f(v)).length
  const groups = { passa: v => v[0] === 'passa', arriscado: v => v[0] === 'arriscado' && v[1] !== 'passa', evoluir: v => v[0] !== 'passa' && v[1] === 'passa', falha: v => v[0] === 'falha' && v[1] !== 'passa' }
  const label = { passa: '✓ Já passas', evoluir: '⬆ Passas se completares cartas', arriscado: '! Arriscados', falha: '✕ Ainda não passas' }
  const areas = [...db.events.map(a => ({ n: a.name, ks: a.quests.map(q => [`fase/${q.id}`, `${q.name} ${q.diff}`]) })), { n: 'Extreme Z-Battles', ks: db.zb.flatMap(z => z.senemy ? [[`zn/${z.id}`, z.name], [`z/${z.id}`, `${z.name} (Super)`]] : [[`z/${z.id}`, z.name]]) }]
  const unknown = db.events.flatMap(a => a.quests).filter(q => !q.enemies.length).length
  view.innerHTML = `<h2>${n(groups.passa)} de ${vs.length} combates</h2><p>É o que a ${esc(current().name)} já deve passar com as cartas prontas. Com todas completas seriam ${n(v => v[1] === 'passa')}.</p>
    <div id="free">${freeBox(p)}</div>
    <h2>A tua sequência</h2>${seq.length ? `<p class="dim">Evolui por esta ordem. Refaz-se sozinha sempre que mudas a box.</p>${seq.slice(0, 15).map((x, i) => seqItem(x, i + 1)).join('')}${seq.length > 15 ? `<button id="more">Ver as outras ${seq.length - 15} cartas</button>` : ''}` : '<p>Tens as cartas UR e LR todas completas.</p>'}
    <h2>Eventos</h2><div class="seg" role="group" aria-label="Filtro">${Object.keys(label).map(k => `<button data-g="${k}">${label[k]} (${n(groups[k])})</button>`).join('')}</div><div id="list"></div>
    <p class="dim">Previsão rápida, com as mesmas regras da página de cada evento. Lá, a equipa é afinada para o boss e pode correr melhor. ${unknown} fases ficaram de fora por a fonte não ter os inimigos.</p>`
  const draw = g => {
    view.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === g))
    $('#list').innerHTML = areas.map(a => ({ n: a.n, ks: a.ks.filter(([k]) => p.now[k] && groups[g](p.now[k])) })).filter(a => a.ks.length).map(a => `<details class="box"><summary><b>${esc(a.n)}</b> <span class="dim">${a.ks.length}</span></summary>${a.ks.map(([k, t]) => `<a class="box" href="#/equipa/${k}">${esc(t)} ${beaten(k) ? '<span class="v passa">✓ Já passaste</span>' : ''}</a>`).join('')}</details>`).join('') || '<p class="empty">Nenhum combate aqui.</p>'
  }
  $('#more')?.addEventListener('click', e => { e.target.outerHTML = seq.slice(15).map((x, i) => seqItem(x, i + 16)).join('') })
  view.querySelectorAll('[data-g]').forEach(b => b.onclick = () => draw(b.dataset.g))
  draw('passa')
}

function eventos() {
  const p = verdicts()
  view.innerHTML = `<div class="bar"><input id="q" type="search" placeholder="Procurar evento, fase ou inimigo" aria-label="Procurar evento"></div>${p ? '<p class="dim"><i class="dot passa"></i> passas tudo <i class="dot arriscado"></i> passas uma parte <i class="dot falha"></i> ainda não passas</p>' : ''}${modeLinks()}<div id="list"></div>`
  // Cor do evento: só conta as fases com previsão.
  const dot = a => { const l = a.quests.map(x => beaten(`fase/${x.id}`) ? 'passa' : p?.now[`fase/${x.id}`]?.[0]).filter(Boolean), n = l.filter(v => v === 'passa').length; return l.length ? `<i class="dot ${n === l.length ? 'passa' : n || l.includes('arriscado') ? 'arriscado' : 'falha'}"></i> ` : '' }
  const draw = q => {
    const ok = s => s.toLowerCase().includes(q)
    const ev = db.events.map(a => ({ a, qs: a.quests.filter(x => !q || ok(a.name) || ok(x.name) || x.enemies.some(e => ok(e.n))) })).filter(x => x.qs.length)
    const zb = db.zb.filter(z => !q || ok(z.name) || ok(z.nick ?? ''))
    $('#list').innerHTML = ev.map(({ a, qs }) => `<details class="box" ${q && ev.length < 6 ? 'open' : ''}><summary>${banner(a.img)}${dot(a)}<b>${esc(a.name)}</b> <span class="dim">${qs.length} fase${qs.length > 1 ? 's' : ''}</span></summary>${qs.map(x => `<a class="box" href="#/equipa/fase/${x.id}"><b>${esc(x.name)}</b> <span class="dim">${esc(x.diff)}</span> ${badge(`fase/${x.id}`, p)}</a>`).join('')}</details>`).join('') +
      (zb.length ? `<h2>Extreme Z-Battles</h2>${zb.slice(-60).reverse().map(z => `<a class="box" href="#/equipa/z/${z.id}"><b>${esc(z.name)}</b><div class="dim">${esc(z.nick)}</div>${badge(`z/${z.id}`, p)}</a>`).join('')}` : '') || '<p class="empty">Nenhum evento com esse nome.</p>'
  }
  $('#q').oninput = e => draw(e.target.value.trim().toLowerCase())
  draw('')
}

// ---- Ultimate Clash e Dokkan Frontier ----
const until = d => new Date(d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })
const clashNow = () => { const c = db.modes.clash; return c && (!c.to || new Date(c.to) > Date.now()) ? c : null }
const modeLinks = () => `<a class="box" href="#/clash"><b>🏟️ Ultimate Clash</b><div class="dim">${clashNow() ? `${clashNow().n}.ª edição, até ${until(clashNow().to)}` : 'Sem edição aberta neste momento'}</div></a>${db.modes.frontier.length ? `<a class="box" href="#/frontier"><b>🗺️ Dokkan Frontier</b><div class="dim">${db.modes.frontier.length} capítulos, ${db.modes.frontier.reduce((a, c) => a + c.nodes.length, 0)} nós</div></a>` : ''}`
// Cartas UR e LR da box: só as prontas, ou todas como se estivessem completas.
const modeUnits = full => inBox().filter(([c, o]) => ['UR', 'LR'].includes(c.r) && (full || !o.todo)).map(([c, o]) => unit(c, full ? maxed(c, o) : o, names))
const fullBox = min => { const k = localStorage.getItem('modosTodas'); return k == null ? modeUnits(false).length < min : k === '1' }
const fullSwitch = full => `<label class="box row"><span><b>Contar as minhas cartas como completas</b><span class="dim" style="display:block">${modeUnits(false).length} das ${modeUnits(true).length} cartas UR e LR estão prontas. As que ainda tens de evoluir aparecem marcadas.</span></span><input id="full" type="checkbox" ${full ? 'checked' : ''}></label>`
const onFull = again => { $('#full').onchange = e => { localStorage.setItem('modosTodas', e.target.checked ? '1' : '0'); again() } }
const modeCard = (u, label) => card(byId.get(u.id), u.own.todo ? '⬆ EVOLUIR' : label, u.own.todo ? undefined : art(byId.get(u.id)))
const needBox = '<p class="empty">Marca as tuas cartas para eu montar as equipas.</p><a class="box" href="#/cartas"><b>Ir marcar cartas</b></a>'

// Nomes que o kamigame usa, em japonês. Os que faltarem aparecem como estão na fonte.
const FOE = { 天津飯: 'Tien', 栽培マン: 'Saibaiman', ビーデル: 'Videl', 悟飯悟天: 'Gohan & Goten (GT)', スラッグ: 'Lord Slug', ラディッツ: 'Raditz', ナッパ: 'Nappa', ベジータ: 'Vegeta', フリーザ: 'Frieza', セル: 'Cell', クウラ: 'Cooler', ブロリー: 'Broly', ベビー: 'Baby', 悟空: 'Goku', 孫悟空: 'Goku', トランクス: 'Trunks', ピッコロ: 'Piccolo', 魔人ブウ: 'Majin Buu', ジャネンバ: 'Janemba', ビルス: 'Beerus', ヒット: 'Hit', ジレン: 'Jiren' }
// Combates já feitos nesta edição, por conta: { n, won: { inimigo: [ids das 7 cartas] } }. Uma edição nova começa do zero.
const clashes = JSON.parse(localStorage.getItem('clash') ?? '{}')
async function clash() {
  const c = clashNow()
  if (!c) { view.innerHTML = '<p class="empty">Não há Ultimate Clash aberto neste momento. Quando sair uma edição nova, aparece aqui sozinha.</p>'; return }
  if (!inBox().length) { view.innerHTML = needBox; return }
  if (clashes[current().id]?.n !== c.n) clashes[current().id] = { n: c.n, won: {} }
  const st = clashes[current().id], save = () => { localStorage.setItem('clash', JSON.stringify(clashes)); clash() }, foes = c.foes?.length ? clashFoes(c.foes) : [], full = fullBox(35)
  const nameOf = (e, i) => `Nível ${c.foes[i].lv}${c.foes[i].boss ? ' (boss)' : ''}: ${FOE[e.n] ?? e.n}`
  view.innerHTML = `<div class="box"><b>${esc(c.name)}</b><div class="dim">${until(c.from)} a ${until(c.to)}</div><p>Cada equipa leva 7 cartas UR ou LR, sem amigo: o líder e o sublíder são teus e contam os dois. Quem combate já não volta a entrar, por isso reparto a tua box pelos inimigos, a começar pelo mais difícil.</p><p class="dim" style="margin-bottom:0">Não há itens nem Support Memories.</p></div>${fullSwitch(full)}
    ${foes.length ? `<div id="fights">${foes.map((e, i) => `<div class="box" data-fight="${i}"><b>${esc(nameOf(e, i))}</b> <span class="dim" style="color:var(--${e.ty})">${e.cl} ${e.ty}</span><div class="dim">HP ${num(e.hp)} · ATK ${num(e.atk)}${c.foes[i].sup ? ` · super ${num(c.foes[i].sup)}` : ''}</div><div data-team><p class="dim">A montar…</p></div></div>`).join('')}</div>${Object.keys(st.won).length ? '<button id="again">Recomeçar esta edição</button>' : ''}
    <p class="dim">Inimigos do <a style="color:inherit" href="https://kamigame.jp" target="_blank" rel="noopener">kamigame</a>, com valores aproximados. A DEF deles não está publicada: estimo-a igual ao ATK. A previsão não conta com a sorte nas esferas.</p>` : '<p class="box">Os inimigos desta edição ainda não estão publicados. A app volta a procurar três vezes por dia.</p>'}`
  onFull(clash)
  $('#again')?.addEventListener('click', () => { st.won = {}; save() })
  const spent = new Set(Object.values(st.won).flat()), order = foes.map((_, i) => i).sort((a, b) => foes[b].atk - foes[a].atk)
  let units = modeUnits(full).filter(u => !spent.has(u.id)), count = 0
  for (const i of order) {
    const box = view.querySelector(`[data-fight="${i}"] [data-team]`), done = st.won[i]
    if (done) { box.innerHTML = `<p><span class="v passa">✓ Já passaste</span></p><div class="grid">${done.filter(id => byId.has(id)).map(id => card(byId.get(id), 'USADA')).join('')}</div>`; count++; continue }
    await new Promise(r => setTimeout(r, 30))
    if (!box.isConnected) return
    const r = clashTeam(units, names, foes[i])
    if (r.error) { box.innerHTML = `<p class="dim">${esc(r.error)}</p>`; continue }
    const team = [...r.team, r.friend]
    units = units.filter(u => !team.includes(u)); count++
    box.innerHTML = `<p><span class="v ${r.sim.verdict}">${VERDICT[r.sim.verdict]}</span> <span class="dim">${r.sim.won ? `${r.sim.turns} turno${r.sim.turns === 1 ? '' : 's'} · HP mínimo ${Math.round(r.sim.margin * 100)}%` : `falta ${r.sim.why}`}</span></p><div class="grid">${team.map((u, k) => modeCard(u, k ? k === 6 ? 'SUBLÍDER' : '' : 'LÍDER')).join('')}</div><p class="dim">Líder: ${esc(r.team[0].name)}. Sublíder: ${esc(r.friend.name)}. Juntos nas rotações: ${r.rot.map(y => y.map(z => esc(z.u.name)).join(' + ')).join(' e ')}.</p><button data-win>Usei esta equipa e passei</button>`
    box.querySelector('[data-win]').onclick = () => { st.won[i] = team.map(u => u.id); save() }
  }
  if (foes.length && $('#fights')) $('#fights').insertAdjacentHTML('afterend', `<p class="dim">${count * 7} cartas ao todo${count * 7 <= 49 ? ', dentro do limite de 49 da missão que dá Battlefield Memory' : ''}.</p>`)
}

// O que muda em cada nível de Intensity.
const FX = [[/^Ki obtained -(\d+)/, 'recebes menos $1 de Ki'], [/^Evasion will be.*/, 'não dá para esquivar'], [/^Super Attack effects.*/, 'os efeitos dos super ataques não contam'], [/^Additional attacks.*/, 'sem ataques adicionais'], [/^Adds "All-Out.*/, 'ataque total: mais forte, acerta sempre e é eficaz contra todos os tipos'], [/^Critical hits.*/, 'sem críticos'], [/^Damage reduction rate -(\d+)%.*/, 'menos $1% de redução de dano'], [/^Guard will.*/, 'a guarda não funciona']]
const fxText = d => { const f = FX.find(([re]) => re.test(d)); return f ? d.replace(f[0], f[1]) : tr(d) }
// Missões dos nós, as formas que se repetem.
const NODE = [[/^Clear Node \S+ within (\d+) turns?!?/, 'Passar em $1 turnos ou menos'], [/^Clear Node \S+ without any characters in Group A and Group B becoming LOST!?/, 'Passar sem perder nenhuma carta'], [/^Deal ([\d.]+) million or more damage with a single attack and clear Node \S+/, 'Fazer $1 milhões de dano num só ataque e passar'], [/^Clear Node \S+ (?:once )?with at least (\d+) (.+?) Ki Spheres collected!?/, 'Passar depois de apanhar $1 esferas $2'], [/^Clear Node \S+ (?:once )?with (?:at least )?(\d+) (".+?") Category characters on your team!?/, 'Passar com $1 cartas da categoria $2'], [/^Clear Node \S+ (?:once )?with at least (\d+) (.+?) Type characters on your team!?/, 'Passar com $1 cartas $2'],
  [/^Clear Node \S+ (?:once )?with (?:\[.+?\] )?(.+?) on your team!?/, 'Passar com $1 na equipa'], [/^Activate (?:\[.+?\] )?(.+?)'s Active Skill (?:once )?and clear Node \S+/, 'Usar a Active Skill de $1 e passar'], [/^Clear Node \S+ using ONLY Super Attacks.*/, 'Passar só com super ataques, sem ataques normais (os adicionais não contam)'], [/^Clear Node \S+ without receiving any damage/, 'Passar sem sofrer dano'], [/^Activate an Active Skill at least (\d+) times and clear.*/, 'Usar Active Skills $1 vezes, de qualquer carta, e passar'], [/^Clear Node \S+ with at least 1 character who has a Skill Orb.*/, 'Passar com uma carta que tenha skill orbs nos espaços de ouro, prata e bronze'], [/^Deliver the final blow with (?:\[.+?\] )?(.+?)'s (.+?) in Node \S+/, 'Dar o golpe final com $2 de $1'], [/^Clear Node (\S+)!$/, 'Passar o nó $1']]
const frontierNode = id => { for (const ch of db.modes.frontier) { const i = ch.nodes.findIndex(n => n.id === +id); if (i >= 0) return { ch, i, n: ch.nodes[i] } } }
function frontier(id) {
  const at = id && frontierNode(id)
  if (id && !at) return missing()
  if (!at) {
    view.innerHTML = `<div class="box"><b>Como funciona</b><p>Levas dois grupos de 3 cartas. A carta mais à esquerda é a líder e só reforça o seu grupo. O grupo A entra primeiro, e podes trocar de grupo no início do turno.</p><p style="margin-bottom:0">Quanto mais tempo ficas com o mesmo grupo, mais ele se cansa. Trocar também baixa a Intensity do boss. Cada carta tem o seu HP, e só perdes quando as 6 caem.</p></div>${db.modes.frontier.map(ch => sect(`fr${ch.id}`, esc(ch.name), `${ch.nodes.length} nós`, ch.nodes.map(n => `<a class="box" href="#/frontier/${n.id}"><b>Nó ${esc(n.n)}</b> <span class="dim">${esc((n.rounds.at(-1) ?? []).map(e => e.n).slice(0, 2).join(', '))}</span></a>`).join(''))).join('')}`
    return
  }
  const { ch, n } = at, full = fullBox(35), only = names.catSet.has(ch.name)
  $('#title').textContent = `Nó ${n.n}`
  const cat = { cats: [ch.name], names: [], types: [], cls: [], ids: n.req, n: 6, text: `Só personagens da categoria "${ch.name}"` }
  const must = n.req.map(i => ({ cats: [], names: [], types: [], cls: [], ids: [i], n: 1, text: byId.get(i)?.name ?? '' })), units = modeUnits(full), lacking = n.req.filter(i => !own[i] && byId.has(i))
  const ms = n.ms.map(m => ({ ...m, need: requirements(m.d.replace(/within|with a single/g, ''), names), lead: /as leader/.test(m.d) ? db.cards.find(c => m.d.includes(`[${c.title}]`))?.id : null })), extra = ms.flatMap(m => m.need), leader = ms.map(m => m.lead).find(i => i && own[i])
  const nodeText = d => { const t = d.replace(/ (?:of|from) "[^"]+" in Dokkan Frontier/g, ''), f = !english && NODE.find(([re]) => re.test(t)); return f ? t.replace(f[0], f[1]).replace(/!$/, '') : mt(t) }
  const said = m => m.lead ? `Usar ${byId.get(m.lead).name} como líder` : nodeText(m.d)
  view.innerHTML = `<p class="dim">${esc(ch.name)}</p>${sect('frfoes', '👊 Inimigos', `${n.rounds.length} ronda${n.rounds.length === 1 ? '' : 's'}`, n.rounds.map((r, i) => `<b>Ronda ${i + 1}</b>${r.map(e => `<p><span style="color:var(--${e.ty})">●</span> ${esc(e.n)} <span class="dim">${e.cl} ${e.ty}</span><br><span class="dim">${e.sk.map(d => esc(tr(d))).join(' · ')}</span></p>`).join('')}`).join(''))}
    ${n.fx.length ? `<div class="box"><b>🔥 Intensity do boss</b>${n.fx.map(([l, d]) => `<div>Nível ${l}: ${esc(fxText(d))}</div>`).join('')}<div class="dim">Troca de grupo para a baixar.</div></div>` : ''}
    ${only || lacking.length || n.req.length ? `<div class="box"><b>Obrigatório</b>${only ? `<div>${esc(cat.text)}</div>` : ''}${n.req.map(i => `<div>${esc(byId.get(i)?.name ?? 'Carta')} ${own[i] ? '<span class="v passa">Tens</span>' : '<span class="v falha">Não tens</span>'}</div>`).join('')}</div>` : ''}
    ${n.open.length ? `<div class="box"><b>🔓 Para abrir este nó</b>${n.open.map(d => `<div>${esc(nodeText(d))}</div>`).join('')}</div>` : ''}${ms.length ? `<div class="box"><b>${ms.length > 1 ? 'Missões' : 'Missão'} deste nó</b>${ms.map(m => `<div>${esc(said(m))}</div><div class="dim">${m.rw.map(([a, k]) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(a) ? 'Visual especial de uma carta' : `${esc(a)} ×${k}`).join(' · ')}</div>`).join('')}</div>` : ''}${fullSwitch(full)}<div id="res"></div>`
  onFull(() => frontier(id))
  const base = [...(only ? [cat] : []), ...must.filter(r => own[r.ids[0]])], opt = { rounds: n.rounds }
  let r = groups(units, names, { ...opt, need: [...base, ...extra], leader }), dropped = false
  if (extra.length + (leader ? 1 : 0) && (r.error || r.missing.length || r.noLeader)) { const x = groups(units, names, { ...opt, need: base }); if (!x.error) { r = x; dropped = true } }
  $('#res').innerHTML = r.error ? `<p class="empty">${esc(r.error)}</p>` : `${r.groups.map((g, k) => `<div class="box"><b>Grupo ${'AB'[k]}</b> <span class="dim">${k ? 'fica à espera' : 'entra primeiro'} · líder: ${esc(g[0].u.name)}</span><div class="grid">${g.map((x, i) => modeCard(x.u, i ? '' : 'LÍDER')).join('')}</div><table><tr><th>Carta</th><th>ATK</th><th>DEF</th><th>Red.</th></tr>${g.map(x => `<tr><td>${esc(x.u.name)}</td><td>${num(x.s.atk)}</td><td>${num(x.s.def)}</td><td>${Math.round(x.s.dr)}%</td></tr>`).join('')}</table></div>`).join('')}
    <p class="dim">${dropped ? 'Com as tuas cartas não dá para cumprir também a missão, por isso esta equipa é só para passar o nó. ' : ''}Valores estimados ao 3.º turno. A fonte não dá o HP nem o ATK destes inimigos, por isso não prevejo se passas: escolho as cartas mais fortes contra os tipos deles.</p>`
}

function context(kind, id) {
  // Equipa à volta de uma carta: com todas as do jogo (carta) ou só com a box (minhas).
  if (kind === 'carta' || kind === 'minhas') { const c = byId.get(+id); return c && { title: 'Melhor equipa', phases: [], rules: [], star: c, whole: kind === 'carta' } }
  if (kind === 'livre') return { title: 'Equipa livre', phases: [], rules: [] }
  if (kind === 'fase') { const q = db.events.flatMap(a => a.quests).find(x => x.id == id); return q && { title: q.name, phases: q.enemies, rules: q.req.map(r => r[0]), noData: !q.enemies.length, stageId: q.stage, key: `fase/${id}`, tips: tipsFor(db.events.find(a => a.quests.includes(q)).id, q.id) } }
  if (kind === 'zn') { const z = db.zb.find(x => x.id == id); return z && { title: `Z-Battle: ${z.name}`, phases: [z.enemy].filter(Boolean), rules: [], good: z.good, key: `zn/${id}` } }
  if (kind === 'z') { const z = db.zb.find(x => x.id == id); return z && { title: `Z-Battle: ${z.name}`, phases: zEnemy(z), rules: [], good: z.good, key: `z/${id}` } }
  const m = db.missions.flatMap(g => g.list).find(x => x.id == id)
  if (!m) return null
  const text = m.d || m.n, said = [...text.matchAll(/"([^"]+)"/g)].map(x => x[1].toLowerCase()), n = +(text.match(/Stage (\d+)/)?.[1] ?? 0)
  const zb = /Extreme Z-Battle/.test(text) && db.zb.find(z => said.includes((z.nick ?? '').toLowerCase())), areas = db.events.filter(a => said.includes(a.name.toLowerCase()))
  const quests = areas.flatMap(a => a.quests.map(q => ({ a, q }))), one = db.events.flatMap(a => a.quests.map(q => ({ a, q }))).find(x => said.includes(x.q.name.toLowerCase()))
  const hit = zb ? null : (n && quests.find(x => x.q.id % 1000 === n)) || one || quests.at(-1), phases = zb ? zEnemy(zb) : hit?.q.enemies ?? []
  return { title: 'Missão', mission: m, tips: tipsFor(hit?.a.id, hit?.q.id, m.id), phases, rules: [...(hit?.q.req.map(r => r[0]) ?? []), text], stage: zb ? `Extreme Z-Battle: ${zb.name}` : hit && `${hit.a.name}: ${hit.q.name}`, noData: !phases.length, stageId: hit?.q.stage, diff: hit?.q.diff, key: zb ? `z/${zb.id}` : hit && `fase/${hit.q.id}`, noTeam: !/\b(?:Clear|Win|Defeat|Deal|Complete the|KO)\b/i.test(text) || /^Complete all/i.test(text) }
}

const VERDICT = { passa: '✓ Passa', arriscado: '! Arriscado', falha: '✕ Não passa' }
const foeBox = x => `<div class="box" id="foes"><b>${x.noData ? 'A minha fonte não tem os inimigos desta fase' : 'Valores lidos do teu print'}</b>
  ${x.noData ? `<p class="dim">Abre a fase no DokkanInfo, tira print onde se veja HP, ATK, DEF e redução de dano, e carrega-o aqui.</p><p><a style="color:var(--accent)" href="https://dokkaninfo.com/events/challenge/${Math.floor(x.stageId / 1e4)}/${x.stageId}" target="_blank" rel="noopener">1. Abrir no DokkanInfo ↗</a></p>` : ''}
  <button class="main" id="foe">${x.noData ? '2. Ler print dos inimigos' : 'Ler outro print'}</button><input id="foeShots" type="file" accept="image/*" multiple hidden></div>`

// Mostra o que leu para o utilizador confirmar antes de contar para as equipas.
async function readFoes(files, stage, done) {
  const box = $('#foes'), stop = msg => { box.innerHTML = `<b>${esc(msg)}</b><p><button id="again">Tentar outra vez</button></p>`; $('#again').onclick = done }
  box.innerHTML = '<p class="empty" id="say" role="status">A preparar a leitura…</p>'
  let list
  try { list = await readEnemies(files, t => { const el = $('#say'); if (el) el.textContent = t }) } catch (e) { console.error(e); if (box.isConnected) stop('Não consegui ler o print. Verifica a internet e se o ficheiro é uma imagem.'); return }
  if (!box.isConnected) return
  if (!list.length) { stop('Não encontrei HP, ATK e DEF neste print. Tira-o mais de perto, com os números bem visíveis.'); return }
  const field = (k, n, v) => `<label>${n}<input name="${k}" inputmode="numeric" value="${v == null ? '' : v.toLocaleString('pt-PT', { useGrouping: 'always' })}"></label>`
  box.innerHTML = `<b>Confirma o que li</b><p class="dim">Compara com o print. Os campos vazios não apareciam ou não se liam. Sem redução de dano, conto 0%.</p>${list.map((e, i) => `<fieldset class="foe"><legend>Fase ${i + 1}</legend>${field('hp', 'HP', e.hp)}${field('atk', 'ATK', e.atk)}${field('def', 'DEF', e.def)}${field('dr', 'Redução de dano %', e.dr)}
    <label>Tipo<select name="ty"><option value="">Não sei</option>${['AGL', 'TEQ', 'INT', 'STR', 'PHY'].map(t => `<option>${t}</option>`).join('')}</select></label><label>Classe<select name="cl"><option value="">Não sei</option><option>Super</option><option>Extreme</option></select></label><button type="button" class="del">Retirar</button></fieldset>`).join('')}
    <p id="bad" role="alert"></p><button class="main" id="ok">Usar estes valores</button>`
  box.querySelectorAll('.del').forEach(b => b.onclick = () => b.parentElement.remove())
  $('#ok').onclick = () => {
    const rows = [...box.querySelectorAll('.foe')].map((el, i) => {
      const v = k => el.querySelector(`[name=${k}]`).value, n = k => +v(k).replace(/\D/g, '')
      return { n: `Inimigo ${i + 1}`, hp: n('hp'), atk: n('atk'), def: n('def'), ty: v('ty'), cl: v('cl'), sk: [['', 'Damage Reduction', Math.min(95, parseFloat(v('dr').replace(',', '.')) || 0), '']] }
    })
    if (!rows.length || [...box.querySelectorAll('.foe')].some((el, i) => !rows[i].hp || !rows[i].atk || !/\d/.test(el.querySelector('[name=def]').value))) { $('#bad').textContent = 'Falta o HP, o ATK ou a DEF de um inimigo. Vê no print e completa.'; return }
    foes[stage] = rows; localStorage.setItem('inimigos', JSON.stringify(foes)); useFoes(); done()
  }
}

// cardId e step: equipa para as medalhas de um passo dessa carta, que ainda não pode contar com ela evoluída.
async function equipa(kind, id, cardId, step) {
  const x = context(kind, id)
  if (!x) return missing()
  const goal = byId.get(+cardId), path = goal && steps(goal.path)[step] ? steps(goal.path) : null
  $('#title').textContent = x.title
  const need = x.rules.flatMap(r => requirements(r, names, x.mission && r === x.rules.at(-1) ? x.mission.ch : [])), out = new Set(x.rules.flatMap(r => [...(banned(r) ?? [])]))
  const items = x.rules.find(r => /Support Items? are|types of Support Items/i.test(r)), noMem = x.rules.some(r => /Support Memor\w+ (?:are|is|can)(?:not| not)/i.test(r))
  const boss = [...x.phases].sort((a, b) => b.hp - a.hp)[0]
  view.innerHTML = `${x.star ? `<div class="box row"><div style="flex:0 0 64px">${pic(x.star)}</div><div><b>${esc(x.star.name)}</b><div class="dim">${esc(x.star.title)}</div></div></div><div class="seg" role="group" aria-label="Cartas a usar"><button data-kind="carta" aria-pressed="${x.whole}">Todas as cartas do jogo</button><button data-kind="minhas" aria-pressed="${!x.whole}">Só a minha box</button></div>${x.whole || own[id] ? '' : '<p class="dim">Não tens esta carta. Mostro como ficaria se a tivesses completa.</p>'}` : ''}${x.mission ? `<div class="box"><b>${esc(mt(x.mission.d || x.mission.n))}</b>${x.stage ? `<div class="dim">${esc(x.stage)}</div>` : ''}<button data-did="${x.mission.id}" aria-pressed="${isDone(x.mission.id)}" style="margin-top:8px">${isDone(x.mission.id) ? '✓ Feita (tocar para anular)' : 'Já fiz esta missão'}</button></div>` : ''}
  ${x.phases.length ? sect('inimigos', '👊 Inimigos', `${x.phases.length} fase${x.phases.length > 1 ? 's' : ''} de combate`, `<table><tr><th>Inimigo</th><th>HP</th><th>ATK</th><th>DEF</th><th>Red.</th></tr>${x.phases.slice(0, 8).map(e => `<tr><td><span style="color:var(--${e.ty})">●</span> ${esc(e.n)}</td><td>${num(e.hp)}</td><td>${num(e.atk)}</td><td>${num(e.def)}</td><td>${enemyDr(e)}%</td></tr>`).join('')}</table>${x.phases.length > 8 ? `<p class="dim">e mais ${x.phases.length - 8} fases</p>` : ''}`) : ''}
  ${tipBox(x.tips ?? [])}${need.length ? `<div class="box"><b>Obrigatório</b>${[...new Set(need.map(r => r.text))].map(r => `<div class="dim">${esc(mt(r))}</div>`).join('')}</div>` : ''}${out.size ? `<p class="dim">${out.size} cartas proibidas nesta fase, já excluídas.</p>` : ''}${x.stageId && (x.noData || foes[x.stageId]) ? foeBox(x) : ''}<div id="res"><p class="empty">${x.star ? 'A montar as equipas…' : 'A testar equipas contra o evento…'}</p></div>`
  view.querySelectorAll('[data-did]').forEach(b => b.onclick = () => { const on = !isDone(x.mission.id); setDone(x.mission.id, on); b.textContent = on ? '✓ Feita (tocar para anular)' : 'Já fiz esta missão'; b.setAttribute('aria-pressed', on) })
  view.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => location.replace(`#/equipa/${b.dataset.kind}/${id}`))
  if ($('#foe')) {
    $('#foe').onclick = () => $('#foeShots').click()
    $('#foeShots').onchange = e => { if (e.target.files.length) readFoes([...e.target.files], x.stageId, () => equipa(kind, id, cardId, step)) }
  }
  const all = !path && allAt === location.hash, at = path && before(path, goal, +step), mine = path ? [...inBox().filter(([c]) => c !== goal), ...(at ? [[goal, { form: at, dupes: own[goal.id]?.dupes ?? 0 }]] : [])] : inBox(), waiting = mine.filter(([c, o]) => undone(c, o)).length
  if (path) view.insertAdjacentHTML('afterbegin', `<div class="box"><b>Passo ${+step + 1} de ${path.length}: ${path[step].name}</b><div class="dim">${esc(goal.name)} · ${at ? `se entrar, conta como ${FORM[at]}, ainda sem este passo` : 'fica fora da equipa, porque ainda não está evoluída'}. As outras são só as que tens prontas hoje.</div></div>`)
  if (waiting && !x.whole && !path) {
    view.insertAdjacentHTML('afterbegin', `<label class="box row"><span><b>Contar as minhas cartas como completas</b><span class="dim" style="display:block">${waiting} estão por evoluir ou fazer EZA. Liga para veres se o teu plantel chega.</span></span><input id="all" type="checkbox" ${all ? 'checked' : ''}></label>`)
    $('#all').onchange = e => { allAt = e.target.checked ? location.hash : null; equipa(kind, id) }
  }
  const whole = () => pool ??= db.cards.filter(c => ['UR', 'LR'].includes(c.r)).map(c => unit(c, { form: forms(c).at(-1), dupes: 4 }, names))
  let units = x.whole ? whole() : mine.filter(([, o]) => all || !o.todo).map(([c, o]) => unit(c, all ? maxed(c, o) : o, names)).filter(u => !out.has(u.title))
  let star = null
  if (x.star) {
    star = units.find(u => u.id === x.star.id) ?? unit(x.star, maxed(x.star, own[id] ?? { form: 'base', dupes: 0 }), names)
    units = [star, ...units.filter(u => u.same !== star.same)]
  }
  const res = $('#res')
  if (units.length < 6) { res.innerHTML = `<p class="empty">Marca pelo menos 6 cartas na tua box para eu montar equipas. Tens ${units.length} que podem entrar aqui.</p><a class="box" href="#/cartas"><b>Ir marcar cartas</b></a>`; return }
  if (x.noTeam) { res.innerHTML = '<p class="empty">Esta missão não depende da equipa: cumpre-se a jogar, a evoluir ou a usar o que ela pede.</p>'; return }
  await new Promise(r => setTimeout(r, 30))
  const phases = harder(x.phases, factor), list = options(units, names, { phases, need, star })
  if (!res.isConnected) return
  // As trocas só usam cartas prontas, mesmo quando a equipa conta com cartas por completar.
  const spare = () => x.whole ? units : mine.filter(([, o]) => !o.todo).map(([c, o]) => unit(c, o, names)).filter(u => !out.has(u.title))
  const line = r => r.sim ? (r.sim.won ? `${r.sim.turns} turno${r.sim.turns === 1 ? '' : 's'} · HP mínimo ${Math.round(r.sim.margin * 100)}%` : `cai na fase ${r.sim.phase} de ${r.sim.phases} · falta ${r.sim.why}`) : ''
  const logged = new Map()
  const show = open => {
  const good = list.filter(r => r.sim?.verdict === 'passa').length, risky = list.filter(r => r.sim?.verdict === 'arriscado').length
  const summary = !x.phases.length ? (x.noData ? 'A fonte não tem os inimigos desta fase, por isso não consigo prever se a equipa passa.' : '')
    : good ? `${good} das ${list.length} opções devem passar este evento.` : risky ? 'Nenhuma equipa passa com folga. As marcadas como arriscadas podem conseguir.' : 'Com as cartas que marcaste, nenhuma equipa deve passar. Esta é a que chega mais longe.'
  const k = open, r = list[k], tabs = [list.some(y => y.mode === 'win' && !y.error) ? 'win' : 'bal', 'def', 'one'].map(m => list.findIndex(y => y.mode === m && !y.error)).filter(i => i >= 0), rest = list.map((y, i) => i).filter(i => !tabs.includes(i))
  const names3 = { win: 'Melhor', bal: 'Geral', def: 'Defesa', one: 'One shot' }, dot = y => y.sim ? `<i class="dot ${y.sim.verdict}"></i>` : ''
  res.innerHTML = `<div class="tabs" role="group" aria-label="Estilo de equipa">${tabs.map(i => `<button data-mode="${i}" aria-pressed="${i === k}">${dot(list[i])}${names3[list[i].mode]}</button>`).join('')}${rest.length ? `<select id="modes" aria-label="Mais estilos" class="${rest.includes(k) ? 'on' : ''}"><option value="">Mais ${rest.length} ▼</option>${rest.map(i => `<option value="${i}" ${i === k ? 'selected' : ''} ${list[i].error ? 'disabled' : ''}>${MODES[list[i].mode].n}${list[i].sim ? ` · ${VERDICT[list[i].sim.verdict]}` : ''}</option>`).join('')}</select>` : ''}</div>
  <div data-opt="${k}">${r.error ? `<p class="empty">${esc(r.error)}</p>` : `${team(r, x, items, noMem, boss, line)}${sect('amigo', '🤝 Melhor amigo a levar', 'quem ajuda mais esta equipa', `<div data-friend="${k}"><p class="dim">A procurar…</p></div>`)}<button id="share" style="width:100%;margin-bottom:10px">📤 Partilhar esta equipa</button><div id="pic"></div>${x.key && x.phases.length ? '<p class="dim" id="log" role="status"></p>' : ''}`}</div>${summary ? `<p>${summary}</p>` : ''}${factor !== 1 ? `<p class="dim">Com os teus registos, conto com inimigos ${Math.round(Math.abs(factor - 1) * 100)}% mais ${factor > 1 ? 'fortes' : 'fracos'} do que a estimativa inicial.</p>` : ''}<p class="dim">Previsão estimada a partir das passivas, líderes, links e valores dos inimigos. Não conta com a sorte nas esferas, com os itens nem com mecânicas especiais do boss.</p>`
  res.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => show(+b.dataset.mode))
  if ($('#modes')) $('#modes').onchange = e => show(e.target.value === '' ? tabs[0] ?? 0 : +e.target.value)
  // O resultado registado serve para acertar as previsões seguintes.
  $('#mid').innerHTML = ''
  if ($('#log')) {
    const draw = () => {
      const g = logged.get(r), total = Object.values(games).flat().length
      $('#mid').innerHTML = g ? `<span>${g.won ? '✓ Passaste' : '✕ Não passaste'}</span><button data-undo>Anular</button>` : '<button class="yes" data-won="1">Passei</button><button class="no" data-won="">Não passei</button>'
      $('#log').textContent = !g ? 'Usaste esta equipa? Diz em baixo se passaste.' : `Registado: ${g.won ? 'passaste' : 'não passaste'}. ${total < 5 ? `Com mais ${5 - total} registo${total === 4 ? '' : 's'} começo a acertar as previsões.` : 'Já conta para as próximas previsões.'}`
      $('#mid').querySelectorAll('[data-won]').forEach(b => b.onclick = () => { const g = { key: x.key, won: !!b.dataset.won, team: r.team.map(u => [u.id, u.own.form, u.own.dupes ?? 0]) }; (games[current().id] ??= []).push(g); logged.set(r, g); saveGames(); draw() })
      const undo = $('#mid [data-undo]'); if (undo) undo.onclick = () => { games[current().id] = games[current().id].filter(y => y !== g); logged.delete(r); saveGames(); draw() }
    }
    draw()
  }
  $('#share')?.addEventListener('click', () => share($('#pic'), r, x, noMem, line))
  const pal = res.querySelector('[data-friend]'), seek = () => {
    if (!pal.closest('details').open || pal.dataset.done) return
    pal.dataset.done = 1
    const best = friends(r.team, whole().filter(u => !out.has(u.title)), phases, names).filter(y => !y.sim || y.sim.won || y.sim.rank > r.sim.rank)
    pal.innerHTML = best.length ? `<div class="six">${best.map(y => card(y.f, 'AMIGO')).join('')}</div>${best.map(y => `<p><b>${esc(y.f.name)}</b> <span class="dim">${esc(y.f.title)}${y.sim ? ` · ${VERDICT[y.sim.verdict]} · ${line(y)}` : ''}</span></p>`).join('')}<p class="dim">Conta com um amigo na última evolução e com todas as cópias. O resultado de cima conta com ${esc(r.friend.name)} como amigo.</p>` : '<p>Leva um amigo igual ao teu líder. Não encontrei outro que ajude mais.</p>'
  }
  if (pal) { pal.closest('details').addEventListener('toggle', seek); setTimeout(seek, 50) }
  // Tocar numa carta da equipa mostra por quem a trocar sem deixar de passar.
  res.querySelectorAll('[data-swap]').forEach(b => b.onclick = async () => {
    const el = b.closest('[data-opt]'), k = +el.dataset.opt, r = list[k], i = +b.dataset.swap, u = r.team[i], box = el.querySelector('.alt')
    const head = `<b>${esc(u.name)}</b> <span class="dim">${esc(u.title)}</span><p><a style="color:var(--accent)" href="#/carta/${u.id}">Abrir esta carta ›</a></p>`
    el.querySelectorAll('[data-swap]').forEach(y => y.setAttribute('aria-pressed', y.dataset.swap === b.dataset.swap))
    box.hidden = false; box.innerHTML = `${head}<p class="dim" role="status">A procurar alternativas…</p>`; box.scrollIntoView()
    await new Promise(y => setTimeout(y, 30))
    if (star && u.id === star.id) { box.innerHTML = `${head}<p class="dim">Esta equipa é feita à volta desta carta, por isso ela não se troca.</p>`; return }
    const alt = swaps(r, i, spare(), names, { phases, need })
    if (!box.isConnected) return
    const ok = r.sim?.verdict === 'passa'
    box.innerHTML = head + (alt.length ? `<p class="dim">${!r.sim ? 'Sem inimigos conhecidos não consigo garantir o resultado. Estas são as que melhor servem esta equipa.' : ok ? 'Com qualquer uma destas a equipa continua a passar.' : 'A equipa ainda não passa com folga, mas com estas não fica pior.'} Toca numa para a trocar.</p>${alt.map((y, j) => `<button class="row swap" data-use="${j}"><span style="flex:0 0 48px">${pic(y.u)}</span><span style="flex:1"><b>${esc(y.u.name)}</b> <span class="dim">${esc(y.u.title)}<br>${line(y)}</span></span>${y.sim ? `<span class="v ${y.sim.verdict}">${VERDICT[y.sim.verdict]}</span>` : ''}</button>`).join('')}`
      : `<p>${ok ? 'Nenhuma das tuas cartas prontas a substitui sem pôr o combate em risco.' : 'Nenhuma das tuas cartas prontas faz melhor neste lugar.'}</p>`)
    box.scrollIntoView()
    box.querySelectorAll('[data-use]').forEach(y => y.onclick = () => { list[k] = { ...alt[y.dataset.use], orig: r.orig ?? r }; show(k); res.querySelector(`[data-opt="${k}"]`).scrollIntoView() })
  })
  res.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { const k = +b.closest('[data-opt]').dataset.opt; list[k] = list[k].orig; show(k); res.querySelector(`[data-opt="${k}"]`).scrollIntoView() })
  }
  show(Math.max(0, list.findIndex(r => !r.error)))
}
let allAt = null // ecrã onde o utilizador ligou "contar como completas"
let pool // cartas do jogo como amigos, preparadas só quando são precisas

const adviceFor = r => r.sim?.why === 'defesa' || (r.sim && r.sim.margin < 0.35) ? 'Leva itens de cura e de redução de dano para os turnos em que o HP desce mais.' : r.sim?.why === 'dano' ? 'Leva itens que sobem o ataque ou mudam esferas de Ki.' : 'Leva um item de cura e um de redução de dano, só por segurança.'
// Mostra a imagem da equipa antes de a partilhar: assim o toque em "Partilhar" é logo aceite pelo telemóvel.
async function share(box, r, x, noMem, line) {
  box.innerHTML = '<p class="dim" role="status">A desenhar a imagem…</p>'
  const c = (u, tag = '') => ({ name: u.name, ty: u.ty, src: `${CDN}character/thumb/card_${u.img}_thumb/card_${u.img}_thumb.png`, tag }), mem = noMem ? [] : memories(db.extra.mem, r.team, r.mode, names, {})
  try {
    const blob = await teamImage({ title: x.stage ?? x.title, stage: x.mission ? mt(x.mission.d || x.mission.n) : x.star ? `${x.star.title}, ${x.star.name}` : db.events.find(a => a.quests.some(q => `fase/${q.id}` === x.key))?.name ?? '', verdict: r.sim && VERDICT[r.sim.verdict], line: line(r), color: { passa: '#3ddc84', arriscado: '#ffc53d', falha: '#ff6b6b' }[r.sim?.verdict],
      team: [...r.team.map((u, i) => c(u, i ? '' : 'LÍDER')), c(r.friend, 'AMIGO')], rots: r.rot.map(y => y.map(z => c(z.u))), floats: r.float.map(y => c(y.u)), notes: [['Itens', adviceFor(r)], ...(mem.length ? [['Support Memories', mem.map(y => y.m.name).join(' · ')]] : [])] })
    if (!box.isConnected) return
    const file = new File([blob], 'equipa-dokkan.png', { type: 'image/png' }), url = URL.createObjectURL(blob), can = phone?.partilhar || navigator.canShare?.({ files: [file] })
    box.innerHTML = `<img alt="Imagem da equipa" style="width:100%;border-radius:10px" src="${url}"><div class="bar" style="margin-top:8px">${can ? '<button class="main" id="send">Partilhar</button>' : ''}${phone ? '' : `<a class="box" style="margin:0" href="${url}" download="equipa-dokkan.png"><b>Guardar imagem</b></a>`}</div>`
    if (can) $('#send').onclick = () => {
      if (!phone) return navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') alert('Não consegui abrir a partilha. Usa "Guardar imagem".') })
      const f = new FileReader(); f.onload = () => phone.partilhar(f.result.split(',')[1]); f.readAsDataURL(blob)
    }
  } catch (e) { console.error(e); box.innerHTML = '<p class="dim">Não consegui desenhar a imagem. Verifica a internet e tenta outra vez.</p>' }
}
function team(r, x, items, noMem, boss, line) {
  const tag = u => u.own.todo ? '⬆' : u.own.form === 'base' ? '' : u.own.form === 'eza' ? 'EZA' : 'SEZA', dmg = v => v < 1 ? '<span class="zero">0</span>' : `<span class="${v > r.hp * 0.35 ? 'hot' : ''}">${num(v)}</span>`
  const slot = (u, sub) => { const i = r.team.indexOf(u); return i < 0 ? card(u, sub) : `<button class="unit" data-swap="${i}" aria-label="Ver alternativas a ${esc(u.name)}">${pic(u)}${lv(sub)}<span>${esc(u.name)}</span></button>` }
  const mem = memories(db.extra.mem, r.team, r.mode, names, { ban: noMem })
  const advice = adviceFor(r)
  const why = (rot, i) => `<b>Rotação ${'AB'[i]}</b> <span class="dim">${r.links[i].length} links em comum, a nível ${linkLevel()}</span><div class="rot">${rot.map((y, j) => slot(y.u, j ? '2.º' : '1.º')).join('')}</div>`
  return `<div class="six">${slot(r.leader, r.leader.own.todo ? 'LÍDER ⬆' : 'LÍDER')}${r.team.slice(1).map(u => slot(u, tag(u))).join('')}${card(r.friend, 'AMIGO')}</div>
  <div class="box res"><div><b>HP</b><br><span class="dim">${num(r.hp)}</span></div>${r.sim ? `<span class="v ${r.sim.verdict}">${VERDICT[r.sim.verdict]}</span><div><span class="dim">${esc(line(r))}</span></div>` : ''}</div>${r.missing.length ? '<p class="hot">Não tens cartas suficientes para cumprir o que é obrigatório.</p>' : ''}
  <p class="dim">${MODES[r.mode].d} Toca numa carta para veres por quem a podes trocar.${r.team.some(u => u.own.todo) ? ` Por completar: ${r.team.filter(u => u.own.todo).map(u => esc(u.name)).join(', ')}.` : ''}</p><div class="box alt" hidden></div>${r.orig ? '<p><button data-back>Voltar à equipa original</button></p>' : ''}
  <p class="dim">${r.friend === r.leader ? 'Líder e amigo' : 'Líder'}: ${esc(r.leader.title)}, ${esc(r.leader.name)}.${r.friend === r.leader ? '' : ` Amigo: ${esc(r.friend.title)}, ${esc(r.friend.name)}.`}</p>
  ${sect('rot', '🔁 Rotações', 'quem entra com quem', `<div class="two">${r.rot.map((y, i) => `<div>${why(y, i)}</div>`).join('')}</div><b>Flutuantes</b> <span class="dim">3.º lugar</span><div class="rot">${r.float.map(y => slot(y.u, '3.º')).join('')}</div>`, true)}
  ${sect('itens', '🎒 Itens e memories', 'o que levar', `<h3>Support Memories</h3>${noMem ? '<p class="dim">Não são permitidas nesta fase.</p>' : mem.length ? mem.map(({ m, share }) => `<p><b>${esc(m.name)}</b> <span class="dim">${esc(m.film ?? '')} · serve a ${Math.round(share * 100)}% da equipa</span><br>${esc(tr(m.d))}</p>`).join('') : '<p class="dim">Nenhuma ajuda esta equipa de forma clara.</p>'}
  <h3>Itens</h3><p>${advice}${items ? `<br><span class="dim">${esc(mt(items))}</span>` : ''}</p>`)}
  ${sect('pot', '✨ Potencial e orbs', 'desta equipa', `<table><tr><th>Carta</th><th>1.º</th><th>2.º</th><th>Orbs</th></tr>${r.team.map(u => { const p = bestPath(u, u.own.form); return `<tr><td>${esc(u.name)}</td><td>${HIPO[p.order[0]]}</td><td>${HIPO[p.order[1]]}</td><td>${p.stat}</td></tr>` }).join('')}</table>`)}
  ${sect('num', '📊 Dano que vais receber', 'defesa e ataque de cada carta', `${r.danger.length ? `<b>Dano que vais receber no turno 5</b><table><tr><th>Carta</th><th>DEF</th><th>Red.</th><th>Normal</th><th>Super</th></tr>${[...r.rot.flat(), ...r.float].map((y, i) => `<tr><td>${esc(y.u.name)}</td><td>${num(y.fifth.def)}</td><td>${Math.round(y.fifth.dr)}%</td><td>${dmg(r.danger[i].normal)}</td><td>${dmg(r.danger[i].sup)}</td></tr>`).join('')}</table>` : `<table><tr><th>Carta</th><th>DEF t1</th><th>DEF t5</th><th>Red.</th><th>ATK t5</th></tr>${[...r.rot.flat(), ...r.float].map(y => `<tr><td>${esc(y.u.name)}</td><td>${num(y.first.def)}</td><td>${num(y.fifth.def)}</td><td>${Math.round(y.fifth.dr)}%</td><td>${num(y.fifth.atk)}</td></tr>`).join('')}</table>`}
  ${boss ? `<p class="dim">Melhor turno: ${num(r.burst)} de dano. O boss mais resistente tem ${num(boss.hp)} de HP${r.burst >= boss.hp ? ', por isso dá para one shot.' : '.'}</p>` : ''}`)}`
}

// Nome do evento mais citado nas descrições do grupo.
function groupTitle(g) {
  const n = {}
  for (const m of g.list) for (const [, k] of m.d.matchAll(/(?:Event|Z-Battle|Z-Area|Tournament|stage|mode)s? "([^"]+)"/gi)) n[k] = (n[k] ?? 0) + 1
  return g.campaign ?? Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? mt(g.list[0].d || g.list[0].n)
}

// ---- dicas dos guias. Linha: [evento, fase ou null, missões, dica, fonte, confirmada] ----
const tip = ([, , , t, src, sure]) => `<p>💡 ${esc(t)} <a class="dim" href="${esc(src)}" target="_blank" rel="noopener">${sure ? 'Confirmado' : 'Fonte'}: ${esc(new URL(src).host)}</a></p>`
const tipBox = (l, title = '💡 Dicas para passar') => l.length ? sect('dicas', title, `${l.length}`, l.map(tip).join('') + '<p class="dim">Vêm de guias da versão japonesa e não foram testadas por mim.</p>', true) : ''
const tipsFor = (event, quest, mission) => db.tips.filter(([e, q, m]) => mission && m.includes(mission) || e === event && (q === quest || q === null) && (!m.length || !mission))
function dicas() {
  view.innerHTML = `<div class="bar"><input id="q" type="search" placeholder="Procurar evento ou dica" aria-label="Procurar dica"></div><div id="list"></div>`
  const draw = q => {
    const l = db.events.map(a => ({ a, t: db.tips.filter(t => t[0] === a.id && (!q || `${a.name} ${t[3]}`.toLowerCase().includes(q))) })).filter(x => x.t.length)
    $('#list').innerHTML = l.map(({ a, t }) => `<details class="box" ${q && l.length < 6 ? 'open' : ''}><summary>${banner(a.img)}<b>${esc(a.name)}</b> <span class="dim">${t.length} ${t.length === 1 ? 'dica' : 'dicas'}</span></summary>${[...new Set(t.map(x => x[1]))].map(id => { const q = a.quests.find(x => x.id === id); return `${q ? `<h3><a href="#/equipa/fase/${id}">${esc(q.name)}</a></h3>` : ''}${t.filter(x => x[1] === id).map(tip).join('')}` }).join('')}</details>`).join('') || '<p class="empty">Nenhuma dica com esse nome.</p>'
  }
  $('#q').oninput = e => draw(e.target.value.trim().toLowerCase())
  draw('')
}

function missoes() {
  view.innerHTML = `<div class="bar"><input id="q" type="search" placeholder="Procurar missão" aria-label="Procurar missão"></div><div id="list"></div>`
  const draw = q => {
    const gs = db.missions.map(g => ({ g, l: g.list.filter(m => !q || (m.n + m.d + mt(m.d) + groupTitle(g)).toLowerCase().includes(q)) })).filter(x => x.l.length).sort((a, b) => (a.g.ends ?? '9').localeCompare(b.g.ends ?? '9'))
    $('#list').innerHTML = gs.map(({ g, l }) => `<details class="box"><summary>${banner(g.img)}<b>${esc(groupTitle(g))}</b> <span class="dim">${l.length} · ${g.ends ? 'até ' + day(g.ends) : 'sem fim'}</span></summary>${l.map(m => `<a class="box" href="#/equipa/missao/${m.id}">${esc(mt(m.d || m.n))}<div class="dim">${m.rw.map(([n, k]) => esc(`${n} x${k}`)).join(' · ')}</div></a>`).join('')}</details>`).join('') || '<p class="empty">Nenhuma missão encontrada.</p>'
  }
  $('#q').oninput = e => draw(e.target.value.trim().toLowerCase())
  draw('')
}

// Só os summons ativos neste momento.
function summons() {
  const day = d => new Date(d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }), live = db.extra.sum.filter(s => Date.now() >= Date.parse(s.from) && Date.now() < Date.parse(s.to))
  const p = inBox().length >= 6 ? verdicts() : null, gift = new Map((p?.gifts ?? []).map(g => [g.id, g]))
  if (inBox().length >= 6 && !p?.gifts) refresh()
  // Cada summon: as cartas em destaque, a cores as que o utilizador tem, e quantos combates novos dá cada uma das outras.
  const summon = s => {
    const l = starsOf(s), miss = l.filter(c => !own[c.id]), n = c => gift.get(c.id)?.wins.length ?? 0, best = [...miss].sort((a, b) => n(b) - n(a)), all = new Set(best.flatMap(c => gift.get(c.id)?.wins ?? [])).size, each = s.rate && s.rate[1] ? s.rate[0] / s.rate[1] : 0
    const says = !Object.keys(own).length ? 'Marca as tuas cartas para eu te dizer se compensa.' : !miss.length ? 'Já tens todas as cartas em destaque. Aqui só tiras cópias.' : !p?.gifts ? 'A testar quanto te ajuda cada carta. Demora uns minutos, podes ir usando a app.' : all ? `A que mais te ajuda é ${esc(best[0].name)}: mais ${n(best[0])} combates. Todas juntas davam ${all}.` : 'Nenhuma das que te faltam te ajuda a passar muito mais do que hoje.'
    const under = c => own[c.id] ? '<b style="color:var(--ok,#5fdc8c)">✓ Tens</b>' : !['UR', 'LR'].includes(c.r) ? '<span class="dim">Só coleção</span>' : !p?.gifts ? '<span class="dim">…</span>' : n(c) ? `<b style="color:var(--accent)">+${n(c)} combates</b>` : '<span class="dim">Ajuda pouco</span>'
    return `<div class="box">${banner(s.img)}<b>${esc(s.name)}</b><div class="dim">até ${day(s.to)} · tens ${l.length - miss.length} de ${l.length} em destaque</div><p>${says}</p><div class="grid">${[...best, ...l.filter(c => own[c.id])].map(c => `<div class="pull ${own[c.id] ? '' : 'off'}">${card(c)}${under(c)}</div>`).join('')}</div>${each ? `<p class="dim" style="margin-bottom:0">Cada carta SSR em destaque sai em cerca de ${each.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}% das summons normais. Numa multi de 10, sem contar com a SSR garantida, a hipótese de tirar uma em concreto anda pelos ${Math.round((1 - (1 - each / 100) ** 10) * 100)}%.</p>` : ''}</div>`
  }
  // Comparação: só contam as SSR em destaque que faltam e ajudam. 50 pedras por multi; o "3 + 1 grátis" conta uma vez.
  const compare = () => {
    if (!p?.gifts || !live.length) return ''
    const stones = current().stones ?? 0
    const rows = live.map(s => {
      const each = s.rate?.[1] ? s.rate[0] / s.rate[1] / 100 : 0, ssr = new Set((s.top ?? []).filter(t => t[1] === 'SSR').map(t => db.formOf.get(t[0]))), help = starsOf(s).filter(c => ssr.has(c) && !own[c.id] && gift.has(c.id)).sort((a, b) => gift.get(b.id).wins.length - gift.get(a.id).wins.length)
      const paid = Math.floor(stones / 50), multis = paid + (paid >= 3 && /3 Multi-Summons and get one FREE/i.test(s.d) ? 1 : 0), odds = m => Math.round((1 - (1 - each * help.length) ** (10 * m)) * 100)
      return { s, help, each, one: odds(1), multis, all: odds(multis), worth: each * help.reduce((a, c) => a + gift.get(c.id).wins.length, 0) }
    }).sort((a, b) => b.worth - a.worth), best = rows[0], star = best.help[0], gain = star && gift.get(star.id).wins.length, seq = order(p), at = seq.findIndex(x => x.wins.length), mine = seq[at]
    const says = !star ? '🔒 <b>Guarda as pedras.</b> Nenhum destes summons te dá combates novos que se notem.'
      : !best.each ? 'A fonte não dá as percentagens destes summons, por isso não os comparo.'
      : mine && mine.wins.length >= gain ? `🔒 <b>Guarda por agora.</b> Completar ${at ? `as primeiras ${at + 1} cartas da tua sequência` : `${esc(mine.c.name)}, que já tens,`} dá mais ${mine.wins.length} combates sem gastar pedras. A melhor carta daqui, ${esc(star.name)}, dá ${gain}.`
      : `🌟 <b>O que mais compensa é ${esc(best.s.name)}.</b> ${esc(star.name)} dá mais ${gain} combates.`
    return `<div class="box"><b>⚖️ Vale a pena?</b><p>${says}</p><table><tr><th>Summon</th><th>Ajudam</th><th>1 multi</th>${stones >= 50 ? '<th>As tuas pedras</th>' : ''}</tr>${rows.map(r => `<tr><td>${esc(r.s.name)}</td><td>${r.help.length}</td><td>${r.each ? `${r.one}%` : '?'}</td>${stones >= 50 ? `<td>${r.each ? `${r.all}%` : '?'}</td>` : ''}</tr>`).join('')}</table>
      <label class="row" style="margin-top:10px"><span>Dragon Stones que tens</span><input id="stones" type="number" inputmode="numeric" min="0" style="width:110px" value="${stones || ''}"></label><p class="dim" style="margin-bottom:0">A percentagem é a hipótese de sair pelo menos uma das cartas que te ajudam. Conta 50 pedras por multi e não conta com a SSR garantida.</p></div>`
  }
  view.innerHTML = `${compare()}<p class="dim">A cores as cartas que tens, a preto e branco as que não tens. "Combates" são os que hoje não passas e passarias com a carta evoluída ao máximo. Os números repetem-se entre cartas, não se somam. Abaixo de 5 digo que ajuda pouco.</p>${live.map(summon).join('') || '<p class="empty">Não há summons ativos neste momento.</p>'}`
  $('#stones')?.addEventListener('change', e => { current().stones = Math.max(0, Math.floor(+e.target.value) || 0); localStorage.setItem('contas', JSON.stringify(acc)); const y = scrollY; summons(); scrollTo(0, y) })
}

function novidades() {
  const day = d => new Date(d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }), recent = [...db.cards].sort((a, b) => (b.rel.latest ?? '').localeCompare(a.rel.latest ?? '')).slice(0, 12)
  view.innerHTML = `<p class="dim">Dados atualizados a ${db.meta.at ? new Date(db.meta.at).toLocaleString('pt-PT', { dateStyle: 'long', timeStyle: 'short' }) : 'data desconhecida'}</p><h2>Cartas novas, EZA e Super EZA</h2><div class="grid">${recent.map(c => card(c, { eza: 'EZA', seza: 'SEZA' }[c.rel.latest_type])).join('')}</div>
  <h2>Notícias do jogo</h2>${db.extra.news.map(n => `<a class="box" href="https://dokkan.fyi/news/${n.id}"><b>${esc(n.t)}</b><div class="dim">${day(n.at)}</div></a>`).join('')}
  <p class="dim">Dados e imagens: <a style="color:inherit" href="https://dokkan.fyi">DOKKAN.FYI</a>. App de fãs, sem ligação à Bandai Namco.</p>`
}

function contas() {
  const draw = () => {
    view.innerHTML = `<p class="dim">Cada conta tem a sua box. As equipas são feitas com as cartas da conta ativa. As previsões contam os links todos a nível 1. Só vale a pena pores nível 10 se os tiveres quase todos no máximo, senão as previsões saem boas demais.</p>${acc.list.map(a => `<div class="box"><div class="row"><div><b>${esc(a.name)}</b><div class="dim">${Object.keys(a.own).length} cartas marcadas</div></div>${a.id === current().id ? '<span class="v passa">Ativa</span>' : `<button data-use="${a.id}">Usar esta</button>`}</div><p><b>🔗 Nível dos links nas previsões</b></p><div class="seg">${[1, 10].map(n => `<button data-links${n}="${a.id}" aria-pressed="${(a.links === 10) === (n === 10)}">Nível ${n}</button>`).join('')}</div><div class="seg"><button data-name="${a.id}">Mudar nome</button>${acc.list.length > 1 ? `<button data-del="${a.id}">Apagar</button>` : ''}</div></div>`).join('')}<button class="main" id="add">Adicionar conta</button>`
    const on = (k, fn) => view.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => { fn(acc.list.find(a => a.id === +b.dataset[k])); own = current().own; saveOwn(); draw() })
    on('use', a => { acc.on = a.id })
    on('links1', a => { delete a.links }); on('links10', a => { a.links = 10 })
    on('name', a => { a.name = prompt('Nome da conta', a.name)?.trim().slice(0, 24) || a.name })
    on('del', a => { if (confirm(`Apagar "${a.name}" e as ${Object.keys(a.own).length} cartas marcadas nela? Não dá para recuperar.`)) { acc.list = acc.list.filter(x => x !== a); delete games[a.id]; saveGames(); delete marks[a.id]; localStorage.setItem('marcas', JSON.stringify(marks)); delete did[a.id]; localStorage.setItem('feitas', JSON.stringify(did)); if (acc.on === a.id) acc.on = acc.list[0].id } })
    $('#add').onclick = () => { const id = Math.max(...acc.list.map(a => a.id)) + 1; acc.list.push({ id, name: `Conta ${id}`, own: {} }); saveOwn(); draw() }
  }
  draw()
}

const missing = () => { view.innerHTML = '<p class="empty">Isto já não existe nos dados atuais.</p>' }
// Botão da barra de baixo a que cada ecrã pertence.
const PLACE = { hoje: 'inicio', gastar: 'plano', links: 'cartas', eventos: 'inicio', missoes: 'inicio', equipa: 'cartas', carta: 'cartas', contas: 'mais', gratis: 'plano', clash: 'inicio', frontier: 'inicio', novidades: 'mais', captar: 'mais', dicas: 'mais' }
const ROUTES = { hoje: ['O que faço hoje', hoje], gastar: ['Onde gastar', gastar], links: ['Treinar links', links], inicio: ['Home', inicio], mais: ['Menu', mais], plano: ['A minha sequência', plano], gratis: ['Cartas grátis', gratis], eventos: ['Eventos', eventos], clash: ['Ultimate Clash', clash], frontier: ['Dokkan Frontier', frontier], missoes: ['Missões', missoes], cartas: ['Cartas', cartas], summons: ['Summons ativos', summons], novidades: ['Novidades', novidades], captar: ['Captar ecrã', captar], dicas: ['Dicas dos eventos', dicas], contas: ['As minhas contas', contas], carta: ['Carta', carta], equipa: ['Equipas', equipa] }
function route() {
  if (!byId) return
  const [, name = 'inicio', ...args] = location.hash.split('/'), [title, fn] = ROUTES[name] ?? ROUTES.inicio
  $('#title').textContent = title
  later()
  const page = ROUTES[name] ? name : 'inicio'
  document.body.dataset.page = page; $('#back').hidden = page === 'inicio'; $('#mid').innerHTML = $('#tools').innerHTML = ''
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === `#/${PLACE[page] ?? page}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))
  scrollTo(0, 0); fn(...args)
}
$('#back').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/inicio' }
if (phone) { const a = Object.assign(document.createElement('a'), { href: '#/captar', id: 'shot', textContent: '📷' }); a.setAttribute('aria-label', 'Captar ecrã'); $('#count').before(a) }
addEventListener('hashchange', route)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js')
load()
