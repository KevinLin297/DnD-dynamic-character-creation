import './Login.css'
import { useState } from 'react';
import {supabase} from '../supabaseClient'

export default function Login () {
	const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState("");

	async function handleLogin() {
		const { data, error } = await supabase.auth.signInWithPassword({
			email: credentials.email,
			password: credentials.password,
		});

		if (error) {
			console.error('Login error:', error);
      setErrors(error.message);
      return;
    }
    localStorage.setItem('user', JSON.stringify(data.user));
    location.href = '/home';
  }

	function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		const { name, value } = e.target;
		setCredentials({ ...credentials, [name]: value });
	}

  return(
    <div className="login_container">
        <h1> DnD Character Creator </h1>
        <h2> Login </h2>
        {errors && <p className="error_message">{errors}</p>}
        <input type="text" name="email" onChange={handleInputChange} placeholder="Email Address" />
        <input type="password" name="password" onChange={handleInputChange} placeholder="Password" />
        <p> Don't have an account? <a href='/sign_in'>Sign Up</a> </p>
        <div className='button_row'>
            <button onClick={handleLogin}>Login</button>
        </div>
    </div>
  );
}