import './Login.css'
import GoogleLogin from '../components/GoogleLogin'
import { readPreferences } from '../preferences'
import { useState } from 'react';
import {supabase} from '../supabaseClient'
import LoadingModal from '../components/loading_modal.tsx';

export default function Login () {
	const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setLoading(true);
		const { data, error } = await supabase.auth.signInWithPassword({
			email: credentials.email,
			password: credentials.password,
		});

		if (error) {
			console.error('Login error:', error);
      setErrors(error.message);
      setLoading(false);
      return;
    }
    setLoading(false);
    location.href = readPreferences(data.user.id).startPage;
  }

	function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		const { name, value } = e.target;
		setCredentials({ ...credentials, [name]: value });
	}

  return(
    <div className="login-container">
        <h1> DnD Character Creator </h1>
        <h2> Login </h2>
        {errors && <p role="alert" className="error-message">{errors}</p>}
        <GoogleLogin disabled={loading} setLoading={setLoading} setErrors={setErrors} />
        <span className="auth-divider">or use email</span>
        <input disabled={loading} type="text" name="email" onChange={handleInputChange} placeholder="Email Address" />
        <input disabled={loading} type="password" name="password" onChange={handleInputChange} placeholder="Password" />
        <p className="auth-switch-prompt">Don't have an account? <a href='/sign_in'>Sign Up</a></p>
        <div className='button-row'>
            <button disabled={loading} onClick={handleLogin}>Login</button>
        </div>
        <LoadingModal isOpen={loading} description="Logging in..." />
    </div>
  );
}
