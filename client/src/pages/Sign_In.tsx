import './Sign_In.css'
import { useState } from 'react';
import { supabase } from '../supabaseClient';
export default function Sign_In () {
	const [credentials, setCredentials] = useState({ username: '', email: '', password: '' , confirmPassword: '' });
  const [errors, setErrors] = useState("");

	async function handleSignUp() {
		if (credentials.password !== credentials.confirmPassword) {
      setErrors("Passwords do not match");
			return;
		}

    const { data, error } = await supabase.auth.signUp({
			email: credentials.email,
			password: credentials.password,
      options: { data: { username: credentials.username } }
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
      return;
    }
    localStorage.setItem('user', JSON.stringify(data.user));
    window.location.href = '/home';
	}

	function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		const { name, value } = e.target;
		setCredentials({ ...credentials, [name]: value });
	}

  return(
    <div className="login_container">
        <h1> DnD Character Creator </h1>
        <h2> Sign In </h2>
        {errors && <p className="error_message">{errors}</p>}
        <input type="text" name="username" onChange={handleInputChange} placeholder=" Username" />
        <input type="text" name="email" onChange={handleInputChange} placeholder="Email Address" />
        <input type="password" name="password" onChange={handleInputChange} placeholder="Password" />
        <input type="password" name="confirmPassword" onChange={handleInputChange} placeholder="Confirm Password" />
        <p>Already have an account? <a href="/">Login</a></p>
        <div className='button_row'>
            <button onClick={handleSignUp}>Sign Up</button>
        </div>
    </div>
  );
}