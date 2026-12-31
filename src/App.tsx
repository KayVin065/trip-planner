import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useMatch, useNavigate, useOutletContext, useParams } from 'react-router'
import './App.css'
import * as db from './db'
import AuthPage from './pages/AuthPage'
import BudgetPage from './pages/BudgetPage'
import ItineraryPage from './pages/ItineraryPage'
import OverviewPage from './pages/OverviewPage'
import PackingPage from './pages/PackingPage'
import ProfilePage from './pages/ProfilePage'
import ResearchPage from './pages/ResearchPage'
import TripsPage from './pages/TripsPage'
import type { Data } from './store'
import { supabase } from './supabase'

/** Pages get the loaded data plus `run`: do a db write, reload, and return an error message or null. */
export type Ctx = { data: Data; session: Session; run: (op: () => Promise<unknown>) => Promise<string | null> }

const sections = ['itinerary', 'research', 'budget', 'packing', 'notes'] as const

const titleCase = (s: string) => s[0].toUpperCase() + s.slice(1)

function Sidebar() {
  const match = useMatch('/trips/:tripId/*')
  const base = match && `/trips/${match.params.tripId}`
  return (
    <nav>
      <NavLink to="/">My trips</NavLink>
      {!base && <NavLink to="/research">Research</NavLink>}
      {base && (
        <>
          <NavLink to={base} end>Overview</NavLink>
          {sections.map((s) => (
            <NavLink key={s} to={`${base}/${s}`}>{titleCase(s)}</NavLink>
          ))}
        </>
      )}
      <NavLink to="/profile">Profile Settings</NavLink>
    </nav>
  )
}

function Layout({ ctx }: { ctx: Ctx }) {
  return (
    <div className="layout">
      <Sidebar />
      <main>
        <Outlet context={ctx} />
      </main>
    </div>
  )
}

function SectionPage() {
  const { data } = useOutletContext<Ctx>()
  const { tripId, section = '' } = useParams()
  const known = data.trips.some((t) => t.id === tripId) && sections.some((s) => s === section)
  if (!known) return <Navigate to="/" replace />
  return <h1>{titleCase(section)} - WIP</h1>
}

function JoinPage() {
  const { run } = useOutletContext<Ctx>()
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let tripId = ''
    run(async () => { tripId = await db.joinTrip(token) }).then((err) => (err ? setMsg(err) : navigate(`/trips/${tripId}`, { replace: true })))
  }, [token, run, navigate])
  return msg ? <p role="alert">{msg}</p> : <p>Joining trip...</p>
}

async function loadAllInto(setData: (d: Data) => void, setError: (e: string | null) => void) {
  try {
    setData(await db.loadAll())
    setError(null)
  } catch (e) {
    setError(e instanceof Error ? e.message : String(e))
  }
}

function SignedIn({ session }: { session: Session }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => loadAllInto(setData, setError), [])
  useEffect(() => { reload() }, [reload])
  const run = useCallback(async (op: () => Promise<unknown>) => {
    try {
      await op()
      await reload()
      return null
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }, [reload])

  if (error) return <main><p role="alert">{error}</p><button type="button" onClick={reload}>Retry</button></main>
  if (!data) return <main><p>Loading...</p></main>
  return (
    <Routes>
      <Route element={<Layout ctx={{ data, session, run }} />}>
        <Route index element={<TripsPage />} />
        <Route path="trips/:tripId" element={<OverviewPage />} />
        <Route path="trips/:tripId/itinerary" element={<ItineraryPage />} />
        <Route path="trips/:tripId/budget" element={<BudgetPage />} />
        <Route path="trips/:tripId/packing" element={<PackingPage />} />
        <Route path="trips/:tripId/research" element={<ResearchPage />} />
        <Route path="trips/:tripId/:section" element={<SectionPage />} />
        <Route path="join/:token" element={<JoinPage />} />
        <Route path="research" element={<ResearchPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

function App() {
  // undefined while the stored session is being read, null when signed out
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <main><p>Loading...</p></main>
  return <BrowserRouter>{session ? <SignedIn key={session.user.id} session={session} /> : <AuthPage />}</BrowserRouter>
}

export default App
