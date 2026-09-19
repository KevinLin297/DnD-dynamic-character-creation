import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../api";
import type { InfoLocation, PlayerInfo } from "../components/player_info";
import { createEmptyPlayer } from "../components/player_info";
import { normalizePlayer } from "../reducers/infoReducer";

export const playerListQueryKey = ["players"] as const;

type SavePlayerInput = { player: PlayerInfo; imageFile?: File | null };

function normalizeLocations(locations: InfoLocation[] | undefined): InfoLocation[] {
  return normalizePlayer({ locations }).locations;
}

export async function fetchPlayers(): Promise<PlayerInfo[]> {
  const response = await api.get("/api/players");
  return (response.data.players || []).map((player: PlayerInfo) => normalizePlayer(player));
}

export async function fetchPlayerLocations(playerId: string): Promise<InfoLocation[]> {
  const response = await api.get(`/api/players/${playerId}/locations`);
  return normalizeLocations(response.data.locations || []);
}

export async function deletePlayer(playerId: string) {
  await api.delete(`/api/players/${playerId}`);
}

export async function savePlayer({ player, imageFile }: SavePlayerInput): Promise<PlayerInfo> {
  let payload = normalizePlayer(player);
  if (imageFile) {
    const formData = new FormData();
    formData.append("image", imageFile);
    const imageResponse = await api.post("/api/players/images", formData);
    payload = { ...payload, image_url: imageResponse.data.imageUrl, image_path: imageResponse.data.imagePath };
  }

  const hasPersistedId = payload.id && payload.id !== "0";
  const response = hasPersistedId
    ? await api.put(`/api/players/${payload.id}`, payload)
    : await api.post("/api/players", payload);

  return normalizePlayer(response.data.player || { ...payload, id: String(response.data.player_id) });
}

export function usePlayersQuery() {
  return useQuery({ queryKey: playerListQueryKey, queryFn: fetchPlayers });
}

export function useEditPlayerMutation() {
  return useMutation({
    mutationFn: async (player: PlayerInfo) => normalizePlayer({
      ...player,
      locations: await fetchPlayerLocations(player.id),
    }),
  });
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
