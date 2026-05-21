import './Sign_In.css'
import { useState } from 'react';

export default function Sign_In () {
	const [credentials, setCredentials] = useState({ username: '', password: '' , confirmPassword: '' });

	function handleLogin() {
		// location.href = '/home';
		console.log(credentials);
	}

	function handleSignUp() {
		location.href = '/sign_in';
	}

	function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		const { name, value } = e.target;
		setCredentials({ ...credentials, [name]: value });
	}

  return(
    <div className="login_container">
        <h1> DnD Character Creator </h1>
        <h2> Sign In </h2>
        <input type="text" name="username" onChange={handleInputChange} placeholder="Username" />
        <input type="password" name="password" onChange={handleInputChange} placeholder="Password" />
        <input type="password" name="confirmPassword" onChange={handleInputChange} placeholder="Confirm Password" />
        <p>Already have an account? <a href="/">Login</a></p>
        <div className='button_row'>
            <button onClick={handleLogin}>Login</button>
            <button onClick={handleSignUp}>Sign Up</button>
        </div>
    </div>
  );
}