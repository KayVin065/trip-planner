import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router'
import type { Ctx } from '../App'
import * as db from '../db'
import { supabase } from '../supabase'

export default function ProfilePage() {
  const { session, run } = useOutletContext<Ctx>()
  const [msg, setMsg] = useState<string | null>(null)
  const user = session.user

  async function saveVenmo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const venmo = String(new FormData(e.currentTarget).get('venmo')).trim().replace(/^@/, '') || null
    setMsg((await run(() => db.updateMyVenmo(user.id, venmo))) ?? 'Saved')
  }

  return (
    <>
      <h1>Profile Settings</h1>
      <p>Signed in as {user.user_metadata.display_name ?? user.email} ({user.email})</p>
      <form onSubmit={saveVenmo}>
        <label>Venmo username <input name="venmo" defaultValue={user.user_metadata.venmo ?? ''} /></label>{' '}
        <button type="submit">Save</button>
        {msg && <p role={msg === 'Saved' ? 'status' : 'alert'}>{msg}</p>}
      </form>
      <p>Friends see a "Pay with Venmo" link to you on the Budget page when this is set.</p>
      <button type="button" onClick={() => supabase.auth.signOut()}>Sign out</button>
      <p>More settings - WIP</p>
    </>
  )
}
