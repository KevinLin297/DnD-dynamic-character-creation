import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FiUser } from 'react-icons/fi'
import api from '../../api'
import { useProfileQuery } from '../hooks/useProfile'
import { imageFileError } from '../validation/character'
import './Profile.css'

function ProfileFields({ userId, username }: { userId: string; username: string | null }) {
  const queryClient = useQueryClient()
  const pictureKey = ['profile-picture', userId]
  const [fileError, setFileError] = useState('')
  const picture = useQuery({
    queryKey: pictureKey,
    queryFn: async ({ signal }) => (await api.get<{ imageUrl: string | null }>('/api/profile/picture', { signal })).data,
  })
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('image', file)
      return (await api.put<{ imageUrl: string }>('/api/profile/picture', form)).data
    },
    onSuccess: async data => {
      await queryClient.cancelQueries({ queryKey: pictureKey })
      queryClient.setQueryData(pictureKey, data)
    },
  })
  return <div className="profile-card">
    <div className="profile-identity">
      <div className="profile-picture">
        {picture.data?.imageUrl ? <img src={picture.data.imageUrl} alt="Your profile picture" /> : <FiUser aria-hidden="true" />}
      </div>
      <div>
        {username && <h2>{username}</h2>}
        <label>Profile picture
          <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" disabled={upload.isPending}
            onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              upload.reset()
              const error = imageFileError(file)
              setFileError(error ?? '')
              if (!error) upload.mutate(file)
            }} />
        </label>
        <small>JPEG, PNG, GIF or WebP · Up to 5 MiB</small>
        {picture.isError && <p role="alert">Couldn’t load your picture. <button onClick={() => picture.refetch()}>Retry</button></p>}
        {(fileError || upload.isError) && <p role="alert">{fileError || 'Couldn’t save your picture. Select the file to retry.'}</p>}
        <p role="status">{upload.isPending ? 'Saving picture…' : upload.isSuccess ? 'Picture saved.' : ''}</p>
      </div>
    </div>
    <fieldset>
      <legend>Player details</legend>
      <p>These fields are for drafting. Text clears when you leave the page.</p>
      <label>About me<textarea rows={3} placeholder="Introduce yourself to the table" /></label>
      <label>Play style<textarea rows={2} placeholder="What do you enjoy in a campaign?" /></label>
    </fieldset>
  </div>
}

export default function Profile() {
  const profile = useProfileQuery()
  return <section className="profile-page">
    <h1>Profile</h1>
    {profile.isError && <p role="alert">Couldn’t load your username. <button onClick={() => profile.refetch()}>Retry</button></p>}
    {profile.userId ? <ProfileFields key={profile.userId} userId={profile.userId} username={profile.username} />
      : <p role="status">Loading profile…</p>}
  </section>
}
