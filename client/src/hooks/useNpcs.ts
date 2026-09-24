import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../api";
import type { InfoLocation, NpcInfo } from "../components/player_info";
import { normalizeNpc } from "../reducers/infoReducer";
import { entityListResponse, imageFileError, imageUploadResponse, locationsResponse, npcSavePayload, saveResponse } from '../validation/character';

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

export function useNpcsQuery() {
  return useQuery({ queryKey: npcListQueryKey, queryFn: fetchNpcs });
}

export function useSaveNpcMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveNpc,
    onSuccess: (savedNpc) => {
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
