import { useState } from 'react'
import Create from './pages/Create.tsx'
import Char_list from './pages/Char_list.tsx'
import Home from './pages/Home.tsx'
import Login from './pages/Login.tsx'
import Sign_In from './pages/Sign_In.tsx'
import './App.css'
import { SiGooglehome } from 'react-icons/si'
import {Route, Routes, useLocation, NavLink} from 'react-router-dom'

function App() {
  const location = useLocation();

  const hidesidebar = location.pathname === "/" || location.pathname === "/sign_in";

  return (
    <div className={hidesidebar ? 'auth_layout' : 'layout'}>
      {!hidesidebar && (
        <aside className="sidebar">
          <h2 className='tabdisplay'>
            <span> <SiGooglehome className='icon'/> </span>
            <span className='linktext'>D&D Character Creator </span>
          </h2>
          <NavLink to="/home" className='tabdisplay'> 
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
          <NavLink to="/" className='tabdisplay' onClick={() => {
            localStorage.removeItem('user');
            localStorage.removeItem('currChar');
            localStorage.removeItem('characters');
          }}>
            <span> <SiGooglehome className='icon'/> </span>
            <span className='linktext'>Logout </span>
          </NavLink>
				</aside>
      )}
      <main className={hidesidebar ? 'auth' : 'page-content'}>
        <Routes>
          <Route path="/home" element={<Home />} />
          <Route path="/sign_in" element={<Sign_In />} />
          <Route path="/" element={<Login />} />
          <Route path="/create" element={<Create />} />
          <Route path="/char_list" element={<Char_list />} />
        </Routes>
      </main>
    </div>


	)
}

export default App
