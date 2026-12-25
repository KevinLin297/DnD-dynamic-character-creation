import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { finishLogin } from '../oauth'

export default function AuthCallback() {
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const url = new URL(window.location.href)
    window.history.replaceState(window.history.state, '', url.pathname)
    let active = true
    finishLogin(url).then(path => {
      if (active) navigate(path, { replace: true })
    }).catch(() => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [navigate])

  return <div className="login-container">
    {failed ? <>
      <p role="alert">Sign-in was canceled or the link expired. Please try again.</p>
      <p className="auth-switch-prompt"><Link to="/" replace>Back to login</Link></p>
    </> : <p role="status">Completing sign-in…</p>}
  </div>
}
