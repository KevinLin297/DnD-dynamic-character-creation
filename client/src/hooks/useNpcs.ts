import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../api";
import type { InfoLocation, NpcInfo } from "../components/player_info";
import { createEmptyNpc } from "../components/player_info";
import { normalizeNpc } from "../reducers/infoReducer";
import { entityListResponse, entityResponse, imageFileError, imageUploadResponse, locationsResponse, npcSavePayload, saveResponse } from '../validation/character';

export const npcListQueryKey = ["npcs"] as const;

type SaveNpcInput = { npc: NpcInfo; imageFile?: File | null };

export async function fetchNpcs(): Promise<NpcInfo[]> {
  const response = await api.get("/api/npcs");
  return entityListResponse(response.data, 'npcs');
}

export async function fetchNpcLocations(npcId: string): Promise<InfoLocation[]> {
  const response = await api.get(`/api/npcs/${npcId}/locations`);
  return locationsResponse(response.data);
}

export async function fetchNpc(npcId: string): Promise<NpcInfo> {
  const response = await api.get(`/api/npcs/${npcId}`);
  return entityResponse(response.data, 'npcs');
}

export async function deleteNpc(npcId: string) {
  await api.delete(`/api/npcs/${npcId}`);
}

export function removeNpcFromList(existing: NpcInfo[] | undefined, npcId: string): NpcInfo[] | undefined {
  return existing?.filter((entry) => String(entry.id) !== String(npcId));
}

export function clearMatchingNpcDraft(
  storage: Pick<Storage, "getItem" | "setItem">,
  npcId: string,
) {
  const draft = storage.getItem("npcDraft");
  if (!draft) return;
  try {
    if (String(JSON.parse(draft).id) === String(npcId)) {
      storage.setItem("npcDraft", JSON.stringify(createEmptyNpc()));
    }
  } catch (error) {
    console.error("Failed to parse local NPC while deleting:", error);
  }
}

export async function saveNpc({ npc, imageFile }: SaveNpcInput): Promise<NpcInfo> {
  let payload = normalizeNpc(npc);
  if (imageFile) {
    const error = imageFileError(imageFile);
    if (error) throw new Error(error);
    const formData = new FormData();
    formData.append("image", imageFile);
    const imageResponse = await api.post("/api/npcs/images", formData);
    const image = imageUploadResponse(imageResponse.data);
    payload = { ...payload, image_url: image.imageUrl, image_path: image.imagePath };
  }
  const response = payload.id && payload.id !== "0"
    ? await api.put(`/api/npcs/${payload.id}`, npcSavePayload(payload))
    : await api.post("/api/npcs", npcSavePayload(payload));
  return saveResponse(response.data, 'npcs');
}

export function useNpcsQuery(enabled = true) {
  return useQuery({ queryKey: npcListQueryKey, queryFn: fetchNpcs, enabled });
}

export function useEditNpcMutation() {
  return useMutation({
    mutationFn: async (npc: NpcInfo) => fetchNpc(npc.id),
  });
}

export function useNpcQuery(npcId: string) {
  return useQuery({ queryKey: ['npcs', npcId], queryFn: () => fetchNpc(npcId), enabled: Boolean(npcId) });
}

export function useDeleteNpcMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (npc: NpcInfo) => deleteNpc(npc.id),
    onSuccess: (_data, npc) => {
      queryClient.setQueryData(npcListQueryKey, (existing: NpcInfo[] | undefined) =>
        removeNpcFromList(existing, npc.id),
      );
      clearMatchingNpcDraft(localStorage, npc.id);
    },
  });
}

export function useSaveNpcMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveNpc,
    onSuccess: (savedNpc) => {
      queryClient.setQueryData(['npcs', savedNpc.id], savedNpc);
      queryClient.setQueryData(npcListQueryKey, (existing: NpcInfo[] | undefined) => {
        if (!existing) return [savedNpc];
        const index = existing.findIndex((entry) => String(entry.id) === String(savedNpc.id));
        if (index === -1) return [...existing, savedNpc];
        const next = [...existing];
        next[index] = savedNpc;
        return next;
      });
    },
  });
}
