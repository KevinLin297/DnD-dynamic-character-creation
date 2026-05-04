import { useState } from 'react'
import Create from './pages/Create.tsx'
import Char_list from './pages/Char_list.tsx'
import Home from './pages/Home.tsx'
import './App.css'
import { BrowserRouter, Route, Routes, Link} from 'react-router-dom'

function App() {
	const [open, setOpen] = useState(false)

  return (
    <BrowserRouter>
    <div className="layout">
        <aside className="sidebar">
          <h2>D&D Character Creator</h2>

          <nav>
            <Link to="/">Home</Link>
            <Link to="/create">Create Character</Link>
            <Link to="/char_list">Character List</Link>
          </nav>
				</aside>

				<main className="page-content">
					<Routes>
						<Route path="/" element={<Home />} />
						<Route path="/create" element={<Create />} />
						<Route path="/char_list" element={<Char_list />} />
					</Routes>
				</main>
        
      </div>
    </BrowserRouter>
	)
}

export default App
