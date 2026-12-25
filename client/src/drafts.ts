import { createContext, useContext, useMemo } from 'react';

export const Account = createContext<string | null>(null);

export function draftStorage(id: string | null) {
  return {
    getItem: (key: string) => id ? localStorage.getItem(id + ':' + key) : null,
    setItem(key: string, value: string) {
      if (id) localStorage.setItem(id + ':' + key, value);
    },
    removeItem(key: string) {
      if (id) localStorage.removeItem(id + ':' + key);
    },
  };
}

export function useDraftStorage() {
  const id = useContext(Account);
  return useMemo(() => draftStorage(id), [id]);
}
