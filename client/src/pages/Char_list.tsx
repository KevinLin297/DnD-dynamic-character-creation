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
    const navigate = useNavigate();
    const [copiedCharacterId, setCopiedCharacterId] = useState("");
    const [copyStatus, setCopyStatus] = useState("");

    const { data: charlist = [], isLoading, isRefetching } = usePlayersQuery();
    const editMutation = useEditPlayerMutation();
    const removeMutation = useDeletePlayerMutation();

    const handleEditCharacter = (character: (typeof charlist)[number]) => {
        editMutation.mutate(character, {
            onSuccess: (updatedCharacter) => {
                localStorage.setItem("playerDraft", JSON.stringify(sanitizePlayerForStorage(updatedCharacter)));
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
                            <div className="character-card" key={character.id}>
                                <div className="character-card-top">
                                    <div className="character-image-box">
                                        {character.image_url ? (
                                            <img src={character.image_url} alt={character.name} className="character-card-image" />
                                        ) : (
                                            <div className="character-placeholder">No Image</div>
                                        )}
                                    </div>

                                    <div className="character-info">
                                        <div className="character-name-row">
                                            <h3>{character.name || "Unnamed Character"}</h3>
                                            <button
                                                type="button"
                                                className="character-copy-id"
                                                aria-label={`Copy ${character.name || "character"} ID`}
                                                title={copiedCharacterId === String(character.id) ? "Copied" : "Copy character ID"}
                                                onClick={() => handleCopyCharacterId(character.id)}
                                            >
                                                {copiedCharacterId === String(character.id) ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
                                            </button>
                                        </div>

                                        <p>
                                            <strong>Level:</strong> {character.level ?? 1}
                                        </p>

                                        <p>
                                            <strong>Race:</strong>{" "}
                                            {character.races?.length ? character.races.join(", ") : "Unknown"}
                                        </p>

                                        <p>
                                            <strong>Class:</strong>{" "}
                                            {character.classes?.length ? character.classes.join(", ") : "Unknown"}
                                        </p>

                                        <p>
                                            <strong>Alignment:</strong> {character.alignment || "Unknown"}
                                        </p>

                                        <div className="character-actions">
                                            <button
                                                type="button"
                                                className="character-action-button"
                                                onClick={() => navigate(`/play-character/${character.id}`)}
                                                disabled={editMutation.isPending || removeMutation.isPending}
                                            >
                                                Play
                                            </button>
                                            <button
                                                type="button"
                                                className="character-action-button character-edit-button"
                                                onClick={() => handleEditCharacter(character)}
                                                disabled={editMutation.isPending || removeMutation.isPending}
                                            >
                                                Edit
                                            </button>

                                            <button
                                                type="button"
                                                className="character-action-button character-remove-button"
                                                onClick={() => handleRemoveCharacter(character)}
                                                disabled={editMutation.isPending || removeMutation.isPending}
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    </div>

                                    <section className="character-abilities" aria-label={`${character.name || "Character"} ability scores`}>
                                        <h4>Ability Scores</h4>
                                        <dl className="ability-score-grid">
                                            <div className="ability-score">
                                                <dt>STR</dt>
                                                <dd>{character.str}</dd>
                                            </div>
                                            <div className="ability-score">
                                                <dt>DEX</dt>
                                                <dd>{character.dex}</dd>
                                            </div>
                                            <div className="ability-score">
                                                <dt>CON</dt>
                                                <dd>{character.con}</dd>
                                            </div>
                                            <div className="ability-score">
                                                <dt>INT</dt>
                                                <dd>{character.int}</dd>
                                            </div>
                                            <div className="ability-score">
                                                <dt>WIS</dt>
                                                <dd>{character.wis}</dd>
                                            </div>
                                            <div className="ability-score">
                                                <dt>CHA</dt>
                                                <dd>{character.cha}</dd>
                                            </div>
                                        </dl>
                                    </section>
                                </div>

                                <div className="character-background-section">
                                    <h4>Background</h4>
                                    <p>{character.background ? character.background : "No background provided."}</p>
                                </div>
                            </div>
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
