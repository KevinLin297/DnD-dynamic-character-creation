import { useState } from 'react'
import Create from './pages/Create.tsx'
import Char_list from './pages/Char_list.tsx'
import Home from './pages/Home.tsx'
import './App.css'
import { SiGooglehome } from 'react-icons/si'
import { BrowserRouter, Route, Routes, Link, useLocation, NavLink} from 'react-router-dom'

function App() {
	const [active, setActive] = useState(true)

  const location = useLocation();

  return (
    <div className="layout">
        <aside className="sidebar">
          <h2 className='tabdisplay'>
            <span> <SiGooglehome className='icon'/> </span>
            <span className='linktext'>D&D Character Creator </span>
          </h2>
          <NavLink to="/" className='tabdisplay'> 
            <span> <SiGooglehome className='icon'/> </span>
            <span className='linktext'>Home </span>
          </NavLink>
          <NavLink to="/create" className='tabdisplay'> 
            <span> <SiGooglehome className='icon'/> </span>
            <span className='linktext'>Create Character </span>
          </NavLink>
          <NavLink to="/char_list" className='tabdisplay'> 
            <span> <SiGooglehome className='icon'/> </span>
            <span className='linktext'>Character List </span>
          </NavLink>
				</aside>

				<main className="page-content">
					<Routes>
						<Route path="/" element={<Home />} />
						<Route path="/create" element={<Create />} />
						<Route path="/char_list" element={<Char_list />} />
					</Routes>
				</main>
        
      </div>
	)
}

export default App
