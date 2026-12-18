import { isAxiosError } from 'axios'

export function sessionError(error: unknown, fallback: string) {
  const message = isAxiosError(error) && error.response?.data?.error
  return typeof message === 'string' ? message : fallback
}

export function movementError(error: unknown) {
  if (isAxiosError(error) && error.response?.status === 400) {
    switch (error.response.data?.details?.[0]?.field) {
      case 'type': return 'This server does not support movement. Restart the API with the latest code.'
      case 'cell': return 'Choose a square inside the map.'
      case 'targetId': return 'Select a current player or enemy token and try again.'
      case 'token': return 'The turn could not be verified. Refresh the table and try again.'
    }
  }
  return sessionError(error, 'Move failed. Try again.')
}
