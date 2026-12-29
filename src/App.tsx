import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useMatch, useOutletContext, useParams } from 'react-router'
import './App.css'
import TripsPage, { type Ctx } from './pages/TripsPage'
import { useData } from './store'

const sections = ['itinerary', 'budget', 'notes'] as const

const titleCase = (s: string) => s[0].toUpperCase() + s.slice(1)

function Sidebar() {
  const match = useMatch('/trips/:tripId/*')
  const base = match && `/trips/${match.params.tripId}`
  return (
    <nav>
      <NavLink to="/">My trips</NavLink>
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

function OverviewPage() {
  const { data } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const trip = data.trips.find((t) => t.id === tripId)
  if (!trip) return <Navigate to="/" replace />
  const labels = data.labels.filter((l) => trip.labelIds.includes(l.id))
  return (
    <>
      <h1>{trip.name}</h1>
      <p>{trip.startDate} to {trip.endDate}</p>
      <p>{labels.map((l) => <span key={l.id} className="chip" style={{ background: l.color }}>{l.name}</span>)}</p>
      <p>Overview - WIP</p>
    </>
  )
}

function SectionPage() {
  const { data } = useOutletContext<Ctx>()
  const { tripId, section = '' } = useParams()
  const known = data.trips.some((t) => t.id === tripId) && sections.some((s) => s === section)
  if (!known) return <Navigate to="/" replace />
  return <h1>{titleCase(section)} - WIP</h1>
}

function App() {
  const [data, setData] = useData()
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout ctx={{ data, setData }} />}>
          <Route index element={<TripsPage />} />
          <Route path="trips/:tripId" element={<OverviewPage />} />
          <Route path="trips/:tripId/:section" element={<SectionPage />} />
          <Route path="profile" element={<h1>Profile Settings - WIP</h1>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
