import type { Session } from '@supabase/supabase-js'
import { supabase } from '../supabase'

export default function ProfilePage({ session }: { session: Session }) {
  return (
    <>
      <h1>Profile Settings</h1>
      <p>Signed in as {session.user.user_metadata.display_name ?? session.user.email} ({session.user.email})</p>
      <button type="button" onClick={() => supabase.auth.signOut()}>Sign out</button>
      <p>More settings - WIP</p>
    </>
  )
}
