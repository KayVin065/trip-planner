import { supabase } from './supabase'

/** Call one of our /api functions (which hold the third-party keys) as the signed-in user. */
export async function apiGet<T>(fn: 'nps' | 'ridb', params: Record<string, string>): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const res = await fetch(`/api/${fn}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `Request failed (${res.status}). Run the site with "npx vercel dev" for the research APIs.`)
  }
  return res.json()
}
