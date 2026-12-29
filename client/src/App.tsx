import { Account } from './drafts'
import Home from './pages/Home.tsx'
import Login from './pages/Login.tsx'
import Sign_In from './pages/Sign_In.tsx'
import AuthCallback from './pages/AuthCallback'
import UsernameGate from './components/UsernameGate'
import { readPreferences } from './preferences'
import type { User } from '@supabase/supabase-js'
import './App.css'
import { SiGooglehome } from 'react-icons/si'
import { GiCharacter, GiDiceTwentyFacesTwenty } from 'react-icons/gi'
import { FaUsers } from 'react-icons/fa6'
import { FiLogOut, FiSettings, FiUser } from 'react-icons/fi'
import {Route, Routes, useLocation, NavLink, useNavigate} from 'react-router-dom'
import { lazy, Suspense, useEffect, useState } from 'react'
import { signOutAndClearDrafts, supabase } from './supabaseClient.ts'
import { socket } from './socket'
import { useSessionStore } from './stores/sessionStore'
import AccountQueries from './components/AccountQueries'

const Create = lazy(() => import('./pages/Create.tsx'))
const CreateNpc = lazy(() => import('./pages/CreateNpc.tsx'))
const Char_list = lazy(() => import('./pages/Char_list.tsx'))
const Npc_list = lazy(() => import('./pages/Npc_list.tsx'))
const PlayCharacter = lazy(() => import('./pages/PlayCharacter.tsx'))
const PlayNpc = lazy(() => import('./pages/PlayNpc.tsx'))
const Session = lazy(() => import('./pages/Session'))
const Profile = lazy(() => import('./pages/Profile'))
const Settings = lazy(() => import('./pages/Settings'))
const SessionGame = lazy(() => import('./pages/SessionGame'))

function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const gamePage = /^\/session\/[^/]+\/?$/i.test(location.pathname);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const account = user?.id ?? null;
  const hidesidebar = ['/', '/sign_in', '/auth/callback'].includes(location.pathname);

  useEffect(() => {
    localStorage.removeItem('user');
    let previousToken: string | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user.id ?? null;
      setUser(session?.user ?? null);
      document.documentElement.classList.toggle('reduce-motion', userId ? readPreferences(userId).reduceMotion : false);
      if (previousToken !== session?.access_token) {
        socket.disconnect();
        previousToken = session?.access_token;
        socket.auth = previousToken ? { token: previousToken } : {};
      }
      const watching = useSessionStore.getState().sessionId;
      if (previousToken && watching && !socket.active) socket.connect();
    });
    return () => {
      subscription.unsubscribe();
      socket.disconnect();
      socket.auth = {};
    };
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => navigate('/');
    window.addEventListener('auth-expired', handleAuthExpired);

    return () => window.removeEventListener('auth-expired', handleAuthExpired);
  }, [navigate]);

  useEffect(() => {
    if (user === null && !hidesidebar) navigate('/', { replace: true });
  }, [user, hidesidebar, navigate]);

  async function handleLogout() {
    try {
      await signOutAndClearDrafts();
      navigate('/');
    } catch {
      window.alert('Sign out failed. Please try again.');
    }
  }
  if (!hidesidebar && !user) return <p role="status">Checking session…</p>;
  const googleAccount = user?.app_metadata.provider === 'google' ||
    user?.identities?.some(identity => identity.provider === 'google')
  const content = (
    <div className={gamePage ? 'game-layout' : hidesidebar ? 'auth-layout' : 'layout'}>
      {!hidesidebar && !gamePage && (
        <aside className="sidebar">
          <h2 className='tabdisplay sidebar-title'>
            <span> <GiDiceTwentyFacesTwenty className='icon sidebar-brand-icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext sidebar-brand-text'><span>DND Character</span><span>Creator</span></span>
          </h2>
          <NavLink to="/home" className='tabdisplay'> 
            <span> <SiGooglehome className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Home </span>
          </NavLink>
          <NavLink to="/session" className='tabdisplay'>
            <span><GiDiceTwentyFacesTwenty className='icon' aria-hidden="true" /></span>
            <span className='linktext'>Session</span>
          </NavLink>
          <NavLink to="/profile" className="tabdisplay">
            <span><FiUser className="icon" aria-hidden="true" /></span>
            <span className="linktext">Profile</span>
          </NavLink>
          <NavLink to="/create" className='tabdisplay'> 
            <span> <GiCharacter className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Create Player </span>
          </NavLink>
          <NavLink to="/create-npc" className='tabdisplay'>
            <span> <GiCharacter className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Create NPC </span>
          </NavLink>
          <NavLink to="/char_list" className='tabdisplay'> 
            <span> <FaUsers className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Player List </span>
          </NavLink>
          <NavLink to="/npc_list" className='tabdisplay'>
            <span> <FaUsers className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>NPC List </span>
          </NavLink>
          <NavLink to="/settings" className="tabdisplay" title="Settings">
            <span><FiSettings className="icon" aria-hidden="true" /></span>
            <span className="linktext">Settings</span>
          </NavLink>
          <button type="button" className="tabdisplay" onClick={handleLogout}>
            <span> <FiLogOut className='icon' aria-hidden="true" focusable="false"/> </span>
            <span className='linktext'>Logout </span>
          </button>
				</aside>
      )}
      <main className={gamePage ? 'game-page' : hidesidebar ? 'auth' : 'page-content'}>
        {/* Keep the callback mounted while the code exchange updates the session. */}
        <Account.Provider value={account} key={hidesidebar ? 'auth' : account}>
        {(account || hidesidebar) && <Routes>
          <Route path="/session" element={<Session />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={user && <Settings key={user.id} user={user} />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/session/:sessionId" element={<SessionGame />} />
          <Route path="/home" element={<Home />} />
          <Route path="/sign_in" element={<Sign_In />} />
          <Route path="/" element={<Login />} />
          <Route path="/create" element={<Create />} />
          <Route path="/create-npc" element={<CreateNpc />} />
          <Route path="/char_list" element={<Char_list />} />
          <Route path="/npc_list" element={<Npc_list />} />
          <Route path="/play-character" element={<PlayCharacter />} />
          <Route path="/play-character/:infoId" element={<PlayCharacter />} />
          <Route path="/play-npc" element={<PlayNpc />} />
          <Route path="/play-npc/:infoId" element={<PlayNpc />} />
        </Routes>}
        </Account.Provider>
      </main>
    </div>


  )
  return <AccountQueries key={hidesidebar ? 'auth' : account}>
    <Suspense fallback={<p role="status">Loading page...</p>}>
      {!hidesidebar && user && googleAccount
        ? <UsernameGate userId={user.id} onLogout={handleLogout}>{content}</UsernameGate>
        : content}
    </Suspense>
  </AccountQueries>
}

export default App
