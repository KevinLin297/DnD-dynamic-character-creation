import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../api";
import type { InfoLocation, PlayerInfo } from "../components/player_info";
import { createEmptyPlayer } from "../components/player_info";
import { normalizePlayer } from "../reducers/infoReducer";
import { entityListResponse, entityResponse, imageFileError, imageUploadResponse, locationsResponse, playerSavePayload, saveResponse } from '../validation/character';

export const playerListQueryKey = ["players"] as const;

type SavePlayerInput = { player: PlayerInfo; imageFile?: File | null };

export async function fetchPlayers(): Promise<PlayerInfo[]> {
  const response = await api.get("/api/players");
  return entityListResponse(response.data, 'players');
}

export async function fetchPlayerLocations(playerId: string): Promise<InfoLocation[]> {
  const response = await api.get(`/api/players/${playerId}/locations`);
  return locationsResponse(response.data);
}

export async function fetchPlayer(playerId: string): Promise<PlayerInfo> {
  const response = await api.get(`/api/players/${playerId}`);
  return entityResponse(response.data, 'players');
}

export async function deletePlayer(playerId: string) {
  await api.delete(`/api/players/${playerId}`);
}

export async function savePlayer({ player, imageFile }: SavePlayerInput): Promise<PlayerInfo> {
  let payload = normalizePlayer(player);
  if (imageFile) {
    const error = imageFileError(imageFile);
    if (error) throw new Error(error);
    const formData = new FormData();
    formData.append("image", imageFile);
    const imageResponse = await api.post("/api/players/images", formData);
    const image = imageUploadResponse(imageResponse.data);
    payload = { ...payload, image_url: image.imageUrl, image_path: image.imagePath };
  }

  const hasPersistedId = payload.id && payload.id !== "0";
  const response = hasPersistedId
    ? await api.put(`/api/players/${payload.id}`, playerSavePayload(payload))
    : await api.post("/api/players", playerSavePayload(payload));

  return saveResponse(response.data, 'players');
}

export function usePlayersQuery(enabled = true) {
  return useQuery({ queryKey: playerListQueryKey, queryFn: fetchPlayers, enabled });
}

export function useEditPlayerMutation() {
  return useMutation({
    mutationFn: async (player: PlayerInfo) => fetchPlayer(player.id),
  });
}

export function usePlayerQuery(playerId: string) {
  return useQuery({ queryKey: ['players', playerId], queryFn: () => fetchPlayer(playerId), enabled: Boolean(playerId) });
}

export function useDeletePlayerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (player: PlayerInfo) => deletePlayer(player.id),
    onSuccess: (_data, player) => {
      queryClient.setQueryData(playerListQueryKey, (existing: PlayerInfo[] | undefined) =>
        existing?.filter((entry) => String(entry.id) !== String(player.id)),
      );
      const draft = localStorage.getItem("playerDraft");
      if (draft) {
        try {
          if (String(JSON.parse(draft).id) === String(player.id)) {
            localStorage.setItem("playerDraft", JSON.stringify(createEmptyPlayer()));
          }
        } catch (error) {
          console.error("Failed to parse local player while deleting:", error);
        }
      }
    },
  });
}

export function useSavePlayerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: savePlayer,
    onSuccess: (savedPlayer) => {
      queryClient.setQueryData(['players', savedPlayer.id], savedPlayer);
      queryClient.setQueryData(playerListQueryKey, (existing: PlayerInfo[] | undefined) => {
        if (!existing) return [savedPlayer];
        const index = existing.findIndex((entry) => String(entry.id) === String(savedPlayer.id));
        if (index === -1) return [...existing, savedPlayer];
        const next = [...existing];
        next[index] = savedPlayer;
        return next;
      });
    },
  });
}
