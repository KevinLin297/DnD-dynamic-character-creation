import { useDraftStorage } from '../drafts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api';
import type { EditableInfo } from '../components/player_info';
import { imageFileError, imageUploadResponse, locationsResponse } from '../validation/character';

type CharacterConfig<T extends EditableInfo> = {
  kind: 'players' | 'npcs';
  draftKey: 'playerDraft' | 'npcDraft';
  empty: () => T;
  serialize: (info: T) => unknown;
  list: (value: unknown) => T[];
  detail: (value: unknown) => T;
  saved: (value: unknown) => T;
};

export function createCharacterResource<T extends EditableInfo>(config: CharacterConfig<T>) {
  const base = '/api/' + config.kind;
  const listKey = [config.kind] as const;
  const detailKey = (id: string) => [config.kind, id] as const;

  async function fetchList() {
    return config.list((await api.get(base)).data);
  }

  async function fetchOne(id: string) {
    return config.detail((await api.get(base + '/' + id)).data);
  }

  async function fetchLocations(id: string) {
    return locationsResponse((await api.get(base + '/' + id + '/locations')).data);
  }

  async function deleteOne(id: string) {
    await api.delete(base + '/' + id);
  }

  function removeFromList(existing: T[] | undefined, id: string) {
    return existing?.filter(entry => String(entry.id) !== String(id));
  }

  function clearMatchingDraft(storage: Pick<Storage, 'getItem' | 'setItem'>, id: string) {
    const draft = storage.getItem(config.draftKey);
    if (!draft) return;
    try {
      if (String(JSON.parse(draft).id) === String(id)) {
        storage.setItem(config.draftKey, JSON.stringify(config.empty()));
      }
    } catch {
      // Ignore malformed drafts.
    }
  }

  async function save(info: T, imageFile?: File | null) {
    if (info.id && info.id !== '0' && !info.sheet_revision) {
      throw new Error('This draft predates version tracking. Reopen the saved sheet before editing.');
    }
    let payload = info;
    if (imageFile) {
      const error = imageFileError(imageFile);
      if (error) throw new Error(error);
      const form = new FormData();
      form.append('image', imageFile);
      const image = imageUploadResponse((await api.post(base + '/images', form)).data);
      payload = { ...payload, image_url: image.imageUrl, image_path: image.imagePath };
    }
    const body = config.serialize(payload);
    if (new Blob([JSON.stringify(body)]).size > 2 * 1024 * 1024) throw new Error('Sheet exceeds the 2 MiB save limit.');
    const response = payload.id && String(payload.id) !== '0'
      ? await api.put(base + '/' + payload.id, body)
      : await api.post(base, body);
    return config.saved(response.data);
  }

  function useList(enabled = true) {
    return useQuery({ queryKey: listKey, queryFn: fetchList, enabled });
  }

  function useDetail(id: string) {
    return useQuery({ queryKey: detailKey(id), queryFn: () => fetchOne(id), enabled: Boolean(id) });
  }

  function useEdit() {
    return useMutation({ mutationFn: (info: T) => fetchOne(info.id) });
  }

  function useDelete() {
    const drafts = useDraftStorage();
    const client = useQueryClient();
    return useMutation({
      mutationFn: (info: T) => deleteOne(info.id),
      onSuccess: (_, { id }) => {
        client.removeQueries({ queryKey: detailKey(id), exact: true });
        client.setQueryData<T[]>(listKey, existing => removeFromList(existing, id));
        clearMatchingDraft(drafts, id);
      },
    });
  }

  return { fetchList, fetchOne, fetchLocations, deleteOne, removeFromList,
    clearMatchingDraft, save, useList, useDetail, useEdit, useDelete };
}
