import { useState } from 'react'
import './App.css'

const pages = ['Overview', 'Budget', 'Itinerary', 'Notes', 'Profile Settings']

function App() {
  const [page, setPage] = useState(pages[0])

  return (
    <div className="layout">
      <nav>
        {pages.map((name) => (
          <button
            key={name}
            type="button"
            aria-current={name === page ? 'page' : undefined}
            onClick={() => setPage(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      <main>
        <h1>{page} - WIP</h1>
      </main>
    </div>
  )
}

export default App
