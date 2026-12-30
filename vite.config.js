import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// npm run dev also serves the Vercel functions in api/ so the REN agent forms work locally.
// Set MPI_LOCAL_STORE=./.local-store (and ADMIN_TOKEN) to keep data in local files instead of Vercel Blob.
function devApi() {
  return {
    name: 'mpi-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = /^\/api\/([a-z-]+)(?:\?|$)/.exec(req.url || '')
        if (!m) return next()
        try {
          const mod = await server.ssrLoadModule('/api/' + m[1] + '.js')
          res.status = c => { res.statusCode = c; return res }
          res.json = o => { if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); return res }
          res.send = b => { res.end(b); return res }
          await mod.default(req, res)
        } catch (e) {
          console.error(e)
          if (!res.headersSent) { res.statusCode = 500; res.end('{"ok":false}') }
        }
      })
    },
  }
}

export default defineConfig({ plugins: [react(), tailwindcss(), devApi()] })
