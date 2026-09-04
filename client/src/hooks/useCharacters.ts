import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../api";
import { createEmptyChar, type CharacterInfo, type CharacterLocation } from "../components/character_info";
import { normalizeCharacter } from "../reducers/characterReducer";

export const characterListQueryKey = ["characters"] as const;

type SaveCharacterInput = {
  character: CharacterInfo;
  imageFile?: File | null;
};

function normalizeLocations(locations: CharacterLocation[] | undefined): CharacterLocation[] {
  return normalizeCharacter({ locations }).locations;
}

export async function fetchCharacters(): Promise<CharacterInfo[]> {
  const response = await api.get("/api/characters");
  const characters = response.data.characters || [];
  return characters.map((character: CharacterInfo) => normalizeCharacter(character));
}

export async function fetchCharacterLocations(charId: string): Promise<CharacterLocation[]> {
  const response = await api.get(`/api/characters/${charId}/locations`);
  return normalizeLocations(response.data.locations || []);
}

export async function deleteCharacter(charId: string) {
  await api.delete(`/api/characters/${charId}`);
}

export async function saveCharacter({ character, imageFile }: SaveCharacterInput): Promise<CharacterInfo> {
  let payload = normalizeCharacter(character);

  if (imageFile) {
    const formData = new FormData();
    formData.append("image", imageFile);
    const imageResponse = await api.post("/api/characters/images", formData);

    payload = {
      ...payload,
      image_url: imageResponse.data.imageUrl,
      image_path: imageResponse.data.imagePath,
    };
  }

  const hasPersistedId = payload.id && payload.id !== "0";
  const response = hasPersistedId
    ? await api.put(`/api/characters/${payload.id}`, payload)
    : await api.post("/api/characters", payload);

  return normalizeCharacter(
    response.data.character || {
      ...payload,
      id: String(response.data.char_id),
      locations: response.data.locations || payload.locations,
    },
  );
}

export function useCharactersQuery() {
  return useQuery({
    queryKey: characterListQueryKey,
    queryFn: fetchCharacters,
  });
}

export function useEditCharacterMutation() {
  return useMutation({
    mutationFn: async (character: CharacterInfo) => {
      const locations = await fetchCharacterLocations(character.id);
      return normalizeCharacter({ ...character, locations });
    },
  });
}

export function useDeleteCharacterMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (character: CharacterInfo) => deleteCharacter(character.id),
    onSuccess: (_data, character) => {
      queryClient.setQueryData(characterListQueryKey, (existing: CharacterInfo[] | undefined) => {
        if (!existing) {
          return existing;
        }

        return existing.filter((entry) => String(entry.id) !== String(character.id));
      });

      const createScreenChar = localStorage.getItem("currChar");
      if (createScreenChar) {
        try {
          const parsed = JSON.parse(createScreenChar);
          if (String(parsed.id) === String(character.id)) {
            localStorage.setItem("currChar", JSON.stringify(createEmptyChar()));
          }
        } catch (error) {
          console.error("Failed to parse local character while deleting:", error);
        }
      }
    },
  });
}

export function useSaveCharacterMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: saveCharacter,
    onSuccess: (savedCharacter) => {
      queryClient.setQueryData(characterListQueryKey, (existing: CharacterInfo[] | undefined) => {
        if (!existing) {
          return [savedCharacter];
        }

        const targetId = String(savedCharacter.id);
        const index = existing.findIndex((entry) => String(entry.id) === targetId);
        if (index === -1) {
          return [...existing, savedCharacter];
        }

        const next = [...existing];
        next[index] = savedCharacter;
        return next;
      });
    },
  });
}
