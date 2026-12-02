import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

function resolveSparql(env: Record<string, string>): { origin: string; path: string } | null {
  const explicit = (env.SPARQL_ENDPOINT || '').trim().replace(/\/$/, '')
  if (explicit) {
    const u = new URL(explicit)
    return { origin: u.origin, path: u.pathname }
  }

  const base = (env.TRIPLE_STORE_URL || 'http://localhost:7200').trim().replace(/\/$/, '')
  const repo = (env.TRIPLE_STORE_REPOSITORY || 'HDCAT').trim()
  if (!base || !repo) return null

  const kind = (env.TRIPLE_STORE_KIND || 'rdf4j').trim().toLowerCase()
  const u = new URL(base)
  const path =
    kind === 'fuseki' ? `/${repo}/sparql`.replace(/\/+/g, '/') : `/repositories/${repo}`
  return { origin: u.origin, path: path.startsWith('/') ? path : `/${path}` }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const sparql = resolveSparql(env)
  const port = Number(env.VITE_APP_PORT || 5174)

  if (!sparql) {
    console.warn(
      '[dedissemination] No SPARQL target. Set TRIPLE_STORE_URL + TRIPLE_STORE_REPOSITORY (or SPARQL_ENDPOINT) in .env',
    )
  } else {
    console.info(`[dedissemination] SPARQL proxy /sparql → ${sparql.origin}${sparql.path}`)
  }

  const proxy = sparql
    ? {
        '/sparql': {
          target: sparql.origin,
          changeOrigin: true,
          rewrite: () => sparql.path,
        },
      }
    : undefined

  return {
    plugins: [react()],
    // Keep Dedissemination off Dedicator's :5173 (default here: 5174).
    server: { port, strictPort: true, proxy },
    preview: { port, strictPort: true, proxy },
  }
})
