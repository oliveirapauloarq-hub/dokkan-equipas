// Avalia a box inteira em segundo plano, para o ecrã não bloquear.
import { unit, plan } from './engine.js'
onmessage = ({ data: { ready, full, fights, names } }) => {
  const make = l => l.map(([c, o]) => unit(c, o, names))
  postMessage({ out: plan(make(ready), make(full), fights, names, p => postMessage({ p })) })
}
