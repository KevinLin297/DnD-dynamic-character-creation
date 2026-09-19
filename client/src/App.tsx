import Create from './pages/Create.tsx'
import CreateNpc from './pages/CreateNpc.tsx'
import Char_list from './pages/Char_list.tsx'
import Home from './pages/Home.tsx'
import Login from './pages/Login.tsx'
import Sign_In from './pages/Sign_In.tsx'
import Map from './pages/Map.tsx'
import Dialogue from './pages/Dialogue.tsx'
import Combat from './pages/Combat.tsx'
import './App.css'
import { SiGooglehome } from 'react-icons/si'
import { GiCharacter, GiConversation, GiCrossedSwords, GiDiceTwentyFacesTwenty, GiTreasureMap } from 'react-icons/gi'
import { FaUsers } from 'react-icons/fa6'
import { FiLogOut } from 'react-icons/fi'
import {Route, Routes, useLocation, NavLink, useNavigate} from 'react-router-dom'
import { useEffect } from 'react'
import { supabase } from './supabaseClient.ts'
function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const hidesidebar = location.pathname === "/" || location.pathname === "/sign_in";

  useEffect(() => {
    const handleAuthExpired = () => navigate('/');
    window.addEventListener('auth-expired', handleAuthExpired);

    return () => window.removeEventListener('auth-expired', handleAuthExpired);
  }, [navigate]);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted && !session && !hidesidebar) {
        navigate('/');
      }
    });

    return () => {
      mounted = false;
    };
  }, [hidesidebar, navigate]);

  async function handleLogout() {
    await supabase.auth.signOut();
    localStorage.removeItem('user');
    localStorage.removeItem('characters');
    localStorage.removeItem('playerDraft');
    localStorage.removeItem('npcDraft');
    navigate('/');
  }
  return (
    <div className={hidesidebar ? 'auth-layout' : 'layout'}>
      {!hidesidebar && (
        <aside className="sidebar">
          <h2 className='tabdisplay sidebar-title'>
            <span> <GiDiceTwentyFacesTwenty className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>D&D Character Creator </span>
          </h2>
          <NavLink to="/home" className='tabdisplay'> 
            <span> <SiGooglehome className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Home </span>
          </NavLink>
          <NavLink to="/create" className='tabdisplay'> 
            <span> <GiCharacter className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Create Character </span>
          </NavLink>
          <NavLink to="/create-npc" className='tabdisplay'>
            <span> <GiCharacter className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Create NPC </span>
          </NavLink>
          <NavLink to="/char_list" className='tabdisplay'> 
            <span> <FaUsers className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Character List </span>
          </NavLink>
          <NavLink to="/map" className='tabdisplay'>
            <span> <GiTreasureMap className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Map</span>
          </NavLink>
          <NavLink to="/dialogue" className='tabdisplay'>
            <span> <GiConversation className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Dialogue</span>
          </NavLink>
          <NavLink to="/combat" className='tabdisplay'>
            <span> <GiCrossedSwords className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Combat</span>
          </NavLink>
          <NavLink to="/" className='tabdisplay' onClick={() => 
            handleLogout()
          }>
            <span> <FiLogOut className='icon' aria-hidden="true" focusable="false"/> </span>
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
          <Route path="/create-npc" element={<CreateNpc />} />
          <Route path="/char_list" element={<Char_list />} />
          <Route path="/map" element={<Map />} />
          <Route path="/dialogue" element={<Dialogue />} />
          <Route path="/combat" element={<Combat />} />
        </Routes>
      </main>
    </div>


	)
}

export default App
