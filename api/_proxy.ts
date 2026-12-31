import { createClient } from '@supabase/supabase-js'
import type { IncomingMessage, ServerResponse } from 'node:http'

export type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

function send(res: ServerResponse, status: number, body: string, extra: Record<string, string> = {}) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v)
  res.end(body)
}

/** Only signed-in users may use the proxies, so the keys' rate limits stay ours. */
async function signedIn(req: IncomingMessage): Promise<boolean> {
  const token = req.headers.authorization?.replace(/^Bearer /i, '')
  if (!token) return false
  const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_PUBLISHABLE_KEY!)
  const { error } = await supabase.auth.getUser(token)
  return !error
}

/** Forward an allowed upstream call, passing through only the listed query params. */
export function proxy(opts: { base: string; paths: readonly string[]; params: readonly string[]; headers: Record<string, string>; slim?: Record<string, (body: any) => unknown> }): Handler {
  return async (req, res) => {
    if (!(await signedIn(req))) return send(res, 401, JSON.stringify({ error: 'Sign in required' }))
    const url = new URL(req.url ?? '/', 'http://localhost')
    const path = url.searchParams.get('path') ?? ''
    if (!opts.paths.includes(path)) return send(res, 400, JSON.stringify({ error: 'Unknown path' }))
    const upstream = new URL(`${opts.base}/${path}`)
    for (const p of opts.params) {
      const v = url.searchParams.get(p)
      if (v) upstream.searchParams.set(p, v)
    }
    const r = await fetch(upstream, { headers: opts.headers })
    const body = await r.text()
    if (!r.ok) return send(res, 502, JSON.stringify({ error: `Upstream ${r.status}` }))
    const slim = opts.slim?.[path]
    // public reference data: Vercel's edge serves it for an hour, then keeps serving the old copy for a day while it refreshes
    send(res, 200, slim ? JSON.stringify(slim(JSON.parse(body))) : body, { 'cache-control': 's-maxage=3600, stale-while-revalidate=86400' })
  }
}
