import { useState, type FormEvent } from 'react'
import { supabase } from '../supabase'

export default function AuthPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [msg, setMsg] = useState<string | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = String(f.get('email')).trim()
    const password = String(f.get('password'))
    const displayName = String(f.get('displayName') ?? '').trim()
    if (mode === 'signup' && !displayName) return setMsg('Display name is required')
    const res =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } })
    if (res.error) return setMsg(res.error.message)
    // signUp with email confirmation on returns no session yet
    if (!res.data.session) setMsg('Check your email for a confirmation link, then sign in.')
  }

  return (
    <main>
      <h1>Trip planner</h1>
      <p>
        <button type="button" disabled={mode === 'signin'} onClick={() => { setMode('signin'); setMsg(null) }}>Sign in</button>{' '}
        <button type="button" disabled={mode === 'signup'} onClick={() => { setMode('signup'); setMsg(null) }}>Create account</button>
      </p>
      <form onSubmit={submit}>
        {mode === 'signup' && <><label>Display name <input name="displayName" /></label><br /></>}
        <label>Email <input name="email" type="email" required /></label><br />
        <label>Password <input name="password" type="password" required minLength={6} /></label><br />
        <button type="submit">{mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        {msg && <p role="alert">{msg}</p>}
      </form>
    </main>
  )
}
