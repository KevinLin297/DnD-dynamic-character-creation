import { FcGoogle } from 'react-icons/fc'
import { startGoogleLogin } from '../oauth'

type Props = {
  disabled: boolean
  setLoading: (loading: boolean) => void
  setErrors: (message: string) => void
}

export default function GoogleLogin({ disabled, setLoading, setErrors }: Props) {
  async function signIn() {
    setErrors('')
    setLoading(true)
    try {
      await startGoogleLogin()
    } catch {
      setErrors('Could not start Google sign-in. Try again or use email.')
      setLoading(false)
    }
  }

  return <button className="google-login" type="button" disabled={disabled} onClick={signIn}>
    <FcGoogle aria-hidden="true" size={21} /> Continue with Google
  </button>
}
