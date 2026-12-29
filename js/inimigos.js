// Lê os valores dos inimigos num print (HP, ATK, DEF e redução de dano). Corre no telemóvel; o print não é enviado.
const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js', SRI = 'sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM'

const LABEL = /damage\s*(?:reduction|reduced)(?:\s*rate)?|\bdmg\.?\s*red\w*|\bHP\b|\bATK\b|\bDEF\b|\battack\b|\bdefen[sc]e\b/gi
const kind = s => /^d(?:amage|mg)/i.test(s) ? 'dr' : /^h/i.test(s) ? 'hp' : /^a/i.test(s) ? 'atk' : 'def'
// Um só separador por número, para não colar dois valores vizinhos. O "O" e o "l" são enganos frequentes da leitura.
const NUM = /(\d[\dOol]*(?:([., '])[\dOol]{3}(?:\2[\dOol]{3})*)(?![\dOol])|\d[\dOol]*(?:[.,]\d+)?)\s*(million|mil|[MK]\b)?\s*(%)?/i

function value(s, k) {
  const m = s.match(NUM)
  if (!m) return null
  const raw = m[1].replace(/[Oo]/g, '0').replace(/l/g, '1'), unit = (m[3] ?? '').toLowerCase()
  if (k === 'dr') return +raw <= 100 ? +raw : null
  if (m[4]) return null
  const n = unit ? parseFloat(raw.replace(',', '.')) * (unit === 'k' || unit === 'mil' ? 1e3 : 1e6) : +raw.replace(/\D/g, '')
  return n >= 1000 || (k === 'def' && n === 0) ? Math.round(n) : null
}

// Cada HP novo começa outro inimigo. Aceita "HP 240,000,000" e também os títulos numa linha com os valores na seguinte.
export function parseEnemies(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean), out = []
  let foe = null
  const put = (k, v) => {
    if (v == null) return
    if (k === 'hp' && (!foe || foe.hp != null)) out.push(foe = {})
    if (!foe) out.push(foe = {})
    foe[k] ??= v
  }
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], hits = [...l.matchAll(LABEL)].filter(m => !/(?:super|SA|per turn|of)\s*$/i.test(l.slice(0, m.index)))
    if (!hits.length) continue
    const own = hits.map((m, j) => value(l.slice(m.index + m[0].length, hits[j + 1]?.index), kind(m[0])))
    if (own.some(v => v != null)) { hits.forEach((m, j) => put(kind(m[0]), own[j])); continue }
    const next = [...(lines[i + 1] ?? '').matchAll(new RegExp(NUM.source, 'gi'))].map(m => m[0])
    if (next.length >= hits.length && !(lines[i + 1].match(LABEL))) hits.forEach((m, j) => put(kind(m[0]), value(next[j], kind(m[0]))))
  }
  return out.filter(e => e.hp || e.atk)
}

const library = () => window.Tesseract ? Promise.resolve() : new Promise((ok, no) => {
  const s = Object.assign(document.createElement('script'), { src: LIB, integrity: SRI, crossOrigin: 'anonymous', onload: ok, onerror: () => { s.remove(); no(new Error('sem rede')) } })
  document.head.append(s)
})

// Cinzento, texto escuro em fundo claro e ampliado: é assim que a leitura acerta mais.
async function prepare(file) {
  const b = await createImageBitmap(file), k = Math.min(3, Math.max(1, 1800 / b.width)), cv = document.createElement('canvas')
  cv.width = b.width * k; cv.height = b.height * k
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, cv.width, cv.height)
  const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = Math.max(d[i], d[i + 1], d[i + 2]); sum += d[i] }
  if (sum / (d.length / 4) < 128) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i]
  g.putImageData(im, 0, 0)
  return cv
}

// Só o texto branco, a preto sobre branco: é assim que o jogo escreve quase tudo.
async function white(file) {
  const b = await createImageBitmap(file), cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0)
  const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (150 - Math.min(d[i], d[i + 1], d[i + 2])) * 3 + 128
  g.putImageData(im, 0, 0)
  return cv
}

// Texto de cada print. screen: um ecrã inteiro do jogo, lido também só pelo texto branco.
export async function readText(files, say, screen) {
  await library()
  const w = await window.Tesseract.createWorker('eng'), out = []
  try {
    await w.setParameters({ tessedit_pageseg_mode: screen ? '3' : '6' })
    for (const [n, f] of files.entries()) {
      say(`A ler o print ${n + 1} de ${files.length}…`)
      const text = (await w.recognize(await prepare(f))).data.text
      out.push(screen ? `${(await w.recognize(await white(f))).data.text}\n${text}` : text)
    }
  } finally { await w.terminate() }
  return out
}

export async function readEnemies(files, say) {
  const all = [], key = e => [e.hp, e.atk, e.def].join()
  for (const text of await readText(files, say)) {
    const had = new Set(all.map(key))
    all.push(...parseEnemies(text).filter(e => !had.has(key(e)))) // prints seguidos podem repetir o mesmo inimigo
  }
  return all
}
