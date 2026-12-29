// Avalia a box inteira em segundo plano, para o ecrã não bloquear.
import { unit, plan, chores } from './engine.js'
onmessage = ({ data: { ready, full, fights, list, names } }) => {
  const make = l => l.map(([c, o]) => unit(c, o, names)), a = make(ready), b = make(full)
  // As missões com prazo vêm primeiro, para o ecrã inicial não esperar pelo resto.
  const soon = chores(a, b, list, names)
  postMessage({ soon })
  postMessage({ out: { ...plan(a, b, fights, names, p => postMessage({ p })), ...soon } })
}
