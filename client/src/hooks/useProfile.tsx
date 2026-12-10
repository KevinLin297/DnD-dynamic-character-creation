import { useEffect, useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import api from '../../api';
import { supabase } from '../supabaseClient';

export function profileQueryOptions(userId: string | null | undefined) {
  return queryOptions({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }): Promise<{ username: string | null }> => {
      const { data } = await api.get('/api/profile', { signal });
      if (!data || (data.username !== null && typeof data.username !== 'string')) {
        throw new Error('Invalid profile response');
      }
      return { username: data.username };
    },
  });
}

export function useProfileQuery() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const query = useQuery(profileQueryOptions(userId));

  return {
    ...query,
    userId,
    username: query.data?.username ?? null,
    loading: userId === undefined || (Boolean(userId) && query.isPending),
  };
}
