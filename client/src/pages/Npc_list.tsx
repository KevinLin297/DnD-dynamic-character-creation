import LoadingModal from "../components/loading_modal.tsx";
import { useNavigate } from "react-router-dom";
import { sanitizeNpcForStorage } from "../reducers/infoReducer.ts";
import {
    useDeleteNpcMutation,
    useEditNpcMutation,
    useNpcsQuery,
} from "../hooks/useNpcs.ts";
import "./Char_list.css";

export default function Npc_list() {
    const navigate = useNavigate();
    const { data: npcs = [], isLoading, isRefetching } = useNpcsQuery();
    const editMutation = useEditNpcMutation();
    const removeMutation = useDeleteNpcMutation();

    const handleEditNpc = (npc: (typeof npcs)[number]) => {
        editMutation.mutate(npc, {
            onSuccess: (updatedNpc) => {
                localStorage.setItem("npcDraft", JSON.stringify(sanitizeNpcForStorage(updatedNpc)));
                navigate("/create-npc");
            },
        });
    };

    const handleRemoveNpc = (npc: (typeof npcs)[number]) => {
        removeMutation.mutate(npc);
    };

    const busy = isLoading || isRefetching || editMutation.isPending || removeMutation.isPending;

    return (
        <div className="character-list">
            <section id="npc_list" className="character-list-header">
                <h2>NPC List</h2>
                <p>View, edit, or remove your saved non-player characters. Players are managed in the separate Player List.</p>
            </section>

            <section className="character-list-section">
                {npcs.length === 0 ? (
                    <p className="empty-message">No NPCs found.</p>
                ) : (
                    <div className="character-grid">
                        {npcs.map((npc) => (
                            <div className="character-card" key={npc.id}>
                                <div className="character-card-top">
                                    <div className="character-image-box">
                                        {npc.image_url ? (
                                            <img src={npc.image_url} alt={npc.name} className="character-card-image" />
                                        ) : (
                                            <div className="character-placeholder">No Image</div>
                                        )}
                                    </div>

                                    <div className="character-info">
                                        <h3>{npc.name || "Unnamed NPC"}</h3>
                                        <p><strong>Type:</strong> {npc.type}</p>
                                        <p><strong>Level:</strong> {npc.level ?? 1}</p>
                                        <p><strong>Race:</strong> {npc.races?.length ? npc.races.join(", ") : "Unknown"}</p>
                                        <p><strong>Class:</strong> {npc.classes?.length ? npc.classes.join(", ") : "Unknown"}</p>
                                        <p><strong>Alignment:</strong> {npc.alignment || "Unknown"}</p>

                                        <div className="character-actions">
                                            <button
                                                type="button"
                                                className="character-action-button"
                                                onClick={() => navigate(`/play-npc/${npc.id}`)}
                                                disabled={busy}
                                            >
                                                Play
                                            </button>
                                            <button
                                                type="button"
                                                className="character-action-button character-edit-button"
                                                onClick={() => handleEditNpc(npc)}
                                                disabled={busy}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                className="character-action-button character-remove-button"
                                                onClick={() => handleRemoveNpc(npc)}
                                                disabled={busy}
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    </div>

                                    <section className="character-abilities" aria-label={`${npc.name || "NPC"} ability scores`}>
                                        <h4>Ability Scores</h4>
                                        <dl className="ability-score-grid">
                                            {(["str", "dex", "con", "int", "wis", "cha"] as const).map((ability) => (
                                                <div className="ability-score" key={ability}>
                                                    <dt>{ability.toUpperCase()}</dt>
                                                    <dd>{npc[ability]}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    </section>
                                </div>

                                <div className="character-background-section">
                                    <h4>Background</h4>
                                    <p>{npc.background || "No background provided."}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
            <LoadingModal isOpen={busy} description="Loading NPCs..." />
        </div>
    );
}
