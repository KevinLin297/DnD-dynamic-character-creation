import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../api";
import type { InfoLocation, NpcInfo } from "../components/player_info";
import { normalizeNpc } from "../reducers/infoReducer";

export const npcListQueryKey = ["npcs"] as const;

type SaveNpcInput = { npc: NpcInfo; imageFile?: File | null };

export async function fetchNpcs(): Promise<NpcInfo[]> {
  const response = await api.get("/api/npcs");
  return (response.data.npcs || []).map((npc: NpcInfo) => normalizeNpc(npc));
}

export async function fetchNpcLocations(npcId: string): Promise<InfoLocation[]> {
  const response = await api.get(`/api/npcs/${npcId}/locations`);
  return normalizeNpc({ locations: response.data.locations || [] }).locations;
}

export async function saveNpc({ npc, imageFile }: SaveNpcInput): Promise<NpcInfo> {
  let payload = normalizeNpc(npc);
  if (imageFile) {
    const formData = new FormData();
    formData.append("image", imageFile);
    const imageResponse = await api.post("/api/npcs/images", formData);
    payload = { ...payload, image_url: imageResponse.data.imageUrl, image_path: imageResponse.data.imagePath };
  }
  const response = payload.id && payload.id !== "0"
    ? await api.put(`/api/npcs/${payload.id}`, payload)
    : await api.post("/api/npcs", payload);
  return normalizeNpc(response.data.npc || { ...payload, id: String(response.data.npc_id) });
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
