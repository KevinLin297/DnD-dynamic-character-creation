import { isAxiosError } from 'axios'

export function sessionError(error: unknown, fallback: string) {
  const message = isAxiosError(error) && error.response?.data?.error
  return typeof message === 'string' ? message : fallback
}
