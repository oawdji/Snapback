import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.png': 'image/png',
}

const server = http.createServer(async (req, res) => {
  try {
    const relative = decodeURIComponent(req.url.split('?')[0])
    const filePath = path.join(root, relative === '/' ? 'page.html' : relative)
    if (!path.resolve(filePath).startsWith(root)) {
      res.writeHead(403)
      res.end('forbidden')
      return
    }
    const data = await readFile(filePath)
    res.writeHead(200, {
      'content-type': types[path.extname(filePath)] ?? 'text/plain',
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('not found')
  }
})

server.listen(8787, '127.0.0.1')