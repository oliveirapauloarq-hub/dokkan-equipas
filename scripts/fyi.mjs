// Leitura do DOKKAN.FYI (o robots.txt e o llms.txt do site autorizam leitura automática por IA).
const BASE = 'https://dokkan.fyi/'
const UA = 'Mozilla/5.0 (compatible; dokkan-equipas; personal fan tool)'
const PAUSE = 700
let last = 0, queue = Promise.resolve()

// Um pedido de cada vez, com pausa, para não sobrecarregar o site.
export function get(path, headers) {
  const job = queue.then(async () => {
    for (let attempt = 1; ; attempt++) {
      await new Promise(r => setTimeout(r, Math.max(0, last + PAUSE - Date.now())))
      last = Date.now()
      try {
        const res = await fetch(BASE + path, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(30000) })
        if (res.status === 404) return null
        if (!res.ok) throw new Error('HTTP ' + res.status)
        return await res.text()
      } catch (e) {
        if (attempt === 4) throw new Error(`${path}: ${e.message}`)
        await new Promise(r => setTimeout(r, attempt * 5000))
      }
    }
  })
  queue = job.catch(() => {})
  return job
}

const unescape = s => s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

export function pageProps(html) {
  const attr = html.match(/data-page="(\{[^"]*)"/)
  const json = attr ? unescape(attr[1]) : html.match(/<script[^>]*data-page=[^>]*>([\s\S]*?)<\/script>/)?.[1]
  if (!json) throw new Error('página sem dados: o formato do site mudou?')
  return JSON.parse(json).props
}

// Partes de uma página que o site só carrega depois (Inertia): um só pedido, em JSON.
let version
export async function part(path, component, only) {
  version ??= (await get(path))?.match(/"version":"(\w+)"/)?.[1]
  const t = await get(path, { 'X-Inertia': 'true', 'X-Requested-With': 'XMLHttpRequest', 'X-Inertia-Version': version ?? '', 'X-Inertia-Partial-Component': component, 'X-Inertia-Partial-Data': only })
  return t && JSON.parse(t).props
}

export const props = async path => { const h = await get(path); return h && pageProps(h) }

const clean = s => s
  .replace(/!\[(\w+)\]\([^)]*\)/g, (_, k) => ({ up_g: '↑', down_r: '↓', down_g: '↓', up_r: '↑', once: '[1x] ', forever: '[∞] ' })[k] ?? '')
  .replace(/\\([[\]])/g, '$1').replace(/[ \t]+\n/g, '\n').trim()

function sections(text, level) {
  const mark = '#'.repeat(level) + ' ', out = {}
  let key = ''
  for (const line of text.split('\n')) {
    if (line.startsWith(mark)) out[key = line.slice(mark.length).trim()] = ''
    else out[key] = (out[key] ?? '') + line + '\n'
  }
  return out
}

function form(s) {
  const f = {}
  if (s['Leader Skill']) f.leader = clean(s['Leader Skill'])
  if (s['Super Attacks']) f.sa = [...clean(s['Super Attacks']).matchAll(/^- \*\*(.+?)\*\*(?: \((.*?)\))?: ([\s\S]*?)(?=\n- \*\*|$(?![\s\S]))/gm)].map(m => ({ n: m[1], ki: m[2] ?? '', d: m[3].trim() }))
  if (s['Passive Skill']) {
    const p = clean(s['Passive Skill']), m = p.match(/^\*\*(.+?)\*\*\s*/)
    f.pn = m?.[1] ?? ''
    f.pd = m ? p.slice(m[0].length) : p
  }
  if (s['Active Skill']) f.active = clean(s['Active Skill'])
  return f
}

export function parseCard(md) {
  const s = sections(md, 2)
  const awakened = name => s[name] && form(sections(s[name], 3))
  const known = ['', 'Stats', 'Leader Skill', 'Super Attacks', 'Passive Skill', 'Active Skill', 'Link Skills', 'Categories', 'Extreme Z-Awakening', 'Super Extreme Z-Awakening', 'Awakening Path']
  const other = Object.fromEntries(Object.entries(s).filter(([k]) => !known.includes(k)).map(([k, v]) => [k, clean(v)]))
  return {
    title: md.match(/^# \[(.+?)\]/)?.[1] ?? '',
    cats: [...(s.Categories ?? '').matchAll(/categories\/(\d+)/g)].map(m => +m[1]),
    base: form(s),
    ...(awakened('Extreme Z-Awakening') && { eza: awakened('Extreme Z-Awakening') }),
    ...(awakened('Super Extreme Z-Awakening') && { seza: awakened('Super Extreme Z-Awakening') }),
    path: clean(s['Awakening Path'] ?? '').split('\n').filter(l => /^\d+\./.test(l)).map(l => l.replace(/^\d+\.\s*/, '').replace(/\[((?:\[[^\]]*\]|[^\]])*)\]\(https:\/\/dokkan\.fyi\/characters\/(\d+)\)/g, '$1 {$2}')),
    ...(Object.keys(other).length && { other }),
  }
}
