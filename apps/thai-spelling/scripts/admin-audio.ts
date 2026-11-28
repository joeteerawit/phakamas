import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'

const OVERRIDES = 'src/lessons/audio-overrides.json'

/**
 * Dev-server only API for the /admin/audio page: GET returns audio-overrides.json, POST {id, override}
 * saves one clip's override (null clears it) and regenerates that clip with gen-audio.sh. A failed
 * generation puts the old overrides back. ponytail: one generation at a time, plenty for one editor.
 */
export function adminAudio(): Plugin {
  let queue = Promise.resolve()
  return {
    name: 'admin-audio',
    apply: 'serve',
    // A regenerate rewrites these; watching them would reload the page mid-edit.
    config: () => ({ server: { watch: { ignored: ['**/public/assets/audio/**', `**/${OVERRIDES}`] } } }),
    configureServer(server) {
      server.middlewares.use('/__admin/audio', (req, res) => {
        const send = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method === 'GET') return send(200, JSON.parse(readFileSync(OVERRIDES, 'utf8')))
        if (req.method !== 'POST') return send(405, { error: 'GET or POST' })
        let raw = ''
        req.on('data', (chunk) => (raw += chunk))
        req.on('end', () => {
          queue = queue.then(async () => {
            try {
              const { id, override } = JSON.parse(raw)
              if (typeof id !== 'string' || !/^[\w/-]+$/.test(id)) throw new Error(`bad clip id: ${id}`)
              const before = readFileSync(OVERRIDES, 'utf8')
              const all = JSON.parse(before)
              if (override && Object.keys(override).length) all[id] = override
              else delete all[id]
              const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)))
              writeFileSync(OVERRIDES, `${JSON.stringify(sorted, null, 2)}\n`)
              try {
                await run(id)
              } catch (error) {
                writeFileSync(OVERRIDES, before)
                throw error
              }
              send(200, sorted)
            } catch (error) {
              send(500, { error: String(error instanceof Error ? error.message : error) })
            }
          })
        })
      })
    },
  }
}

const run = (id: string) =>
  new Promise<void>((resolve, reject) =>
    execFile('sh', ['scripts/gen-audio.sh'], { env: { ...process.env, ONLY: id } }, (error, _out, stderr) =>
      error ? reject(new Error(stderr || error.message)) : resolve(),
    ),
  )
