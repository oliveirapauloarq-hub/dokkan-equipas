// Avalia a box inteira em segundo plano, para o ecrã não bloquear.
import { unit, plan, chores, gifts } from './engine.js'
onmessage = ({ data: { ready, full, gift, fights, list, names } }) => {
  const make = l => l.map(([c, o]) => unit(c, o, names)), a = make(ready), b = make(full)
  // As missões com prazo vêm primeiro, para o ecrã inicial não esperar pelo resto.
  const soon = chores(a, b, list, names)
  postMessage({ soon })
  const { miss, ...out } = plan(a, b, fights, names, p => postMessage({ p }))
  postMessage({ out: { ...out, ...soon } })
  // Demora mais e só interessa ao ecrã das cartas grátis: vai no fim.
  postMessage({ gifts: gifts(miss, make(gift), out.steps, names) })
}
