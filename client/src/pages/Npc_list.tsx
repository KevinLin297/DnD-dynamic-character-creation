import { useDraftStorage } from '../drafts';
import CharacterCard from '../components/CharacterCard';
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
  const drafts = useDraftStorage();
    const navigate = useNavigate();
    const { data: npcs = [], isLoading, isRefetching } = useNpcsQuery();
    const editMutation = useEditNpcMutation();
    const removeMutation = useDeleteNpcMutation();

    const handleEditNpc = (npc: (typeof npcs)[number]) => {
        editMutation.mutate(npc, {
            onSuccess: (updatedNpc) => {
                drafts.setItem("npcDraft", JSON.stringify(sanitizeNpcForStorage(updatedNpc)));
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
                            <CharacterCard
                                key={npc.id}
                                character={npc}
                                busy={busy}
                                onPlay={() => navigate(`/play-npc/${npc.id}`)}
                                onEdit={() => handleEditNpc(npc)}
                                onRemove={() => handleRemoveNpc(npc)}
                            />
                        ))}
                    </div>
                )}
            </section>
            <LoadingModal isOpen={busy} description="Loading NPCs..." />
        </div>
    );
}
