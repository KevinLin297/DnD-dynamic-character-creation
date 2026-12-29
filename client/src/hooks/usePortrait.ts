import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../api'

export function usePortrait(path: string) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  const portrait = useQuery({
    queryKey: ['portrait', path],
    enabled: Boolean(path) && !preview,
    queryFn: async ({ signal }) => (await api.post<{ imageUrl: string }>('/api/images/refresh', { path }, { signal })).data.imageUrl,
    staleTime: 20 * 60_000, refetchInterval: 20 * 60_000, retry: false,
  })
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])
  function setImageFile(file: File | null) {
    setPreview(file ? { file, url: URL.createObjectURL(file) } : null)
  }
  return { portrait, previewImageUrl: preview?.url, imageFile: preview?.file, setImageFile }
}
