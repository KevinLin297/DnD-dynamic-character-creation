import './Login.css'
import GoogleLogin from '../components/GoogleLogin'
import { readPreferences } from '../preferences'
import { useState } from 'react';
import { supabase } from '../supabaseClient';
import  LoadingModal  from '../components/loading_modal.tsx';
import { useNavigate } from 'react-router-dom';

export default function Sign_In () {
  const navigate = useNavigate();
	const [credentials, setCredentials] = useState({ username: '', email: '', password: '' , confirmPassword: '' });
  const [errors, setErrors] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmation, setConfirmation] = useState(false);

	async function handleSignUp() {
		if (credentials.password !== credentials.confirmPassword) {
      setErrors("Passwords do not match");
			return;
		}

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
			email: credentials.email,
			password: credentials.password,
      options: {
        data: { username: credentials.username },
        emailRedirectTo: window.location.origin + '/auth/callback',
      }
		});

    if (error) {
			console.error('Sign up error:', error);
      if (error.message === "Anonymous sign-ins are disabled") {
        setErrors('All fields must be filled');
      } 
      else if (error.message === "Unable to validate email address: invalid format") {
        setErrors('Invalid email format');
      }
      else {
        setErrors(error.message);
      }
      setLoading(false);
      return;
    }
    if (!data.session) {
      setLoading(false);
      setConfirmation(true);
      return;
    }
    navigate(readPreferences(data.session.user.id).startPage);
	}

	function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		const { name, value } = e.target;
		setCredentials({ ...credentials, [name]: value });
	}

  return(
    <div className="login-container">
        <h1> DnD Character Creator </h1>
        <h2> Sign Up </h2>
        {confirmation && <p role="status">Check your email and open the confirmation link in this browser.</p>}
        {errors && <p role="alert" className="error-message">{errors}</p>}
        <GoogleLogin disabled={loading} setLoading={setLoading} setErrors={setErrors} />
        <span className="auth-divider">or use email</span>
        <input type="text" name="username" onChange={handleInputChange} placeholder=" Username" />
        <input disabled={loading} type="text" name="email" onChange={handleInputChange} placeholder="Email Address" />
        <input disabled={loading} type="password" name="password" onChange={handleInputChange} placeholder="Password" />
        <input disabled={loading} type="password" name="confirmPassword" onChange={handleInputChange} placeholder="Confirm Password" />
        <p className="auth-switch-prompt">Already have an account? <a href="/">Login</a></p>
        <div className='button-row'>
            <button disabled={loading} onClick={handleSignUp}>Sign Up</button>
        </div>
        <LoadingModal isOpen={loading} description="Signing up..." />
    </div>
  );
}
