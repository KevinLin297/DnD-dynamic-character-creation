import { useDraftStorage } from '../drafts';
import CharacterCard from '../components/CharacterCard';
import LoadingModal from "../components/loading_modal.tsx";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiCheck, FiCopy } from "react-icons/fi";
import { sanitizePlayerForStorage } from "../reducers/infoReducer.ts";
import {
    usePlayersQuery,
    useDeletePlayerMutation,
    useEditPlayerMutation,
} from "../hooks/usePlayers.ts";
import "./Char_list.css";

export default function Char_list() {
  const drafts = useDraftStorage();
    const navigate = useNavigate();
    const [copiedCharacterId, setCopiedCharacterId] = useState("");
    const [copyStatus, setCopyStatus] = useState("");

    const { data: charlist = [], isLoading, isRefetching } = usePlayersQuery();
    const editMutation = useEditPlayerMutation();
    const removeMutation = useDeletePlayerMutation();

    const handleEditCharacter = (character: (typeof charlist)[number]) => {
        editMutation.mutate(character, {
            onSuccess: (updatedCharacter) => {
                drafts.setItem("playerDraft", JSON.stringify(sanitizePlayerForStorage(updatedCharacter)));
                navigate("/create");
            },
        });
    };

    const handleRemoveCharacter = (character: (typeof charlist)[number]) => {
        removeMutation.mutate(character);
    };

    const handleCopyCharacterId = async (characterId: string) => {
        try {
            if (!navigator.clipboard) throw new Error("Clipboard access is unavailable.");
            await navigator.clipboard.writeText(String(characterId));
            setCopiedCharacterId(String(characterId));
            setCopyStatus("Character ID copied.");
        } catch {
            setCopiedCharacterId("");
            setCopyStatus("Unable to copy the character ID.");
        }
    };

    useEffect(() => {
        if (!copyStatus) return;
        const timer = window.setTimeout(() => {
            setCopiedCharacterId("");
            setCopyStatus("");
        }, 2200);
        return () => window.clearTimeout(timer);
    }, [copyStatus]);

    return (
        <div className="character-list">
            <section id="char_list">
                <h2>Player List</h2>
                <p>
                    View, edit, or remove your saved player characters. NPCs are managed in the separate NPC list.
                </p>
            </section>

            <section className="character-list-section">
                {charlist.length === 0 ? (
                    <p className="empty-message">No players found.</p>
                ) : (
                    <div className="character-grid">
                        {charlist.map((character) => (
                            <CharacterCard
                                key={character.id}
                                character={character}
                                busy={editMutation.isPending || removeMutation.isPending}
                                onPlay={() => navigate(`/play-character/${character.id}`)}
                                onEdit={() => handleEditCharacter(character)}
                                onRemove={() => handleRemoveCharacter(character)}
                            >
                                <button
                                    type="button"
                                    className="character-copy-id"
                                    aria-label={`Copy ${character.name || "character"} ID`}
                                    title={copiedCharacterId === String(character.id) ? "Copied" : "Copy character ID"}
                                    onClick={() => handleCopyCharacterId(character.id)}
                                >
                                    {copiedCharacterId === String(character.id) ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
                                </button>
                            </CharacterCard>
                        ))}
                    </div>
                )}
            </section>
            <LoadingModal
                isOpen={isLoading || isRefetching || editMutation.isPending || removeMutation.isPending}
                description="Loading players..."
            />
            <span className="character-copy-status" role="status" aria-live="polite">{copyStatus}</span>
        </div>
    );
}
