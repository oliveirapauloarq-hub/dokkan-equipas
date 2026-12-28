# Dokkan Equipas

App de telemóvel (PWA) para Dragon Ball Z Dokkan Battle: cartas com todas as evoluções, a tua box por conta e equipas testadas contra os inimigos de cada evento.

- **Experimentar no PC:** `npm start` e abrir http://localhost:5177
- **Atualizar os dados à mão:** `npm run update` (ou só uma parte: `node scripts/update.mjs cards`)
- **Testes:** `npm test`

| Ficheiro | Função |
|---|---|
| `scripts/fyi.mjs`, `scripts/update.mjs` | Leem o DOKKAN.FYI e escrevem `data/*.json` |
| `js/engine.js` | Lê passivas e líderes, monta equipas e rotações, estima o combate |
| `js/pt.js` | Traduz o texto das cartas por regras |
| `js/app.js` | Ecrãs |
| `.github/workflows/atualizar.yml` | Atualiza 3 vezes por dia e publica no GitHub Pages |

A box fica só no telemóvel (localStorage). Usa "Guardar cópia" no separador Cartas.

O veredito é uma estimativa: não conta com esferas, itens nem mecânicas especiais dos bosses.

Dados e imagens: [DOKKAN.FYI](https://dokkan.fyi). App de fãs, sem ligação à Bandai Namco.
