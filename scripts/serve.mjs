// Servidor local para experimentar: node scripts/serve.mjs
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const root = path.resolve(import.meta.dirname, '..'), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }
http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'))
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'Content-Type': (type[path.extname(f)] ?? 'application/octet-stream') + '; charset=utf-8' }); fs.createReadStream(f).pipe(r)
}).listen(5177, '127.0.0.1', () => console.log('http://localhost:5177'))
