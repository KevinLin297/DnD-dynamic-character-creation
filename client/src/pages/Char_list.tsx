import LoadingModal from "../components/loading_modal.tsx";
import { useNavigate } from "react-router-dom";
import { sanitizeCharacterForStorage } from "../reducers/characterReducer.ts";
import {
    useCharactersQuery,
    useDeleteCharacterMutation,
    useEditCharacterMutation,
} from "../hooks/useCharacters.ts";
import "./Char_list.css";

export default function Char_list() {
    const navigate = useNavigate();

    const { data: charlist = [], isLoading, isRefetching } = useCharactersQuery();
    const editMutation = useEditCharacterMutation();
    const removeMutation = useDeleteCharacterMutation();

    const handleEditCharacter = (character: (typeof charlist)[number]) => {
        editMutation.mutate(character, {
            onSuccess: (updatedCharacter) => {
                localStorage.setItem("currChar", JSON.stringify(sanitizeCharacterForStorage(updatedCharacter)));
                navigate("/create");
            },
        });
    };

    const handleRemoveCharacter = (character: (typeof charlist)[number]) => {
        removeMutation.mutate(character);
    };

    return (
        <div className="char_list">
            <section id="char_list">
                <h2>Character List</h2>
                <p>
                    Welcome to the character list page! Here, you can view and manage all of your created
                    characters for your Dungeons & Dragons adventures. Whether you're looking to review your
                    characters' stats, update their information, or delete characters you no longer need,
                    this is the place to do it.
                </p>
                <p>
                    You can click on any character to view their details, including their race, class,
                    abilities, equipment, and spells. You can also edit their information or delete them from
                    your list. Keep track of all your characters in one convenient location and easily access
                    them for your next D&D campaign!
                </p>
            </section>

            <section className="char_list_section">
                {charlist.length === 0 ? (
                    <p className="empty_message">No characters found.</p>
                ) : (
                    <div className="char_grid">
                        {charlist.map((character, index) => (
                            <div className="char_card" key={index}>
                                <div className="char_card_top">
                                    <div className="char_image_box">
                                        {character.image_url ? (
                                            <img src={character.image_url} alt={character.name} className="char_image" />
                                        ) : (
                                            <div className="char_placeholder">No Image</div>
                                        )}
                                    </div>

                                    <div className="char_info">
                                        <h3>{character.name || "Unnamed Character"}</h3>

                                        <p>
                                            <strong>Race:</strong>{" "}
                                            {character.races?.length ? character.races.join(", ") : "Unknown"}
                                        </p>

                                        <p>
                                            <strong>Class:</strong>{" "}
                                            {character.classes?.length ? character.classes.join(", ") : "Unknown"}
                                        </p>

                                        <p>
                                            <strong>Level:</strong> {character.level || 1}
                                        </p>

                                        <p>
                                            <strong>Alignment:</strong> {character.alignment || "Unknown"}
                                        </p>

                                        <div className="char_actions">
                                            <button
                                                className="edit_button"
                                                onClick={() => handleEditCharacter(character)}
                                                disabled={editMutation.isPending || removeMutation.isPending}
                                            >
                                                Edit
                                            </button>

                                            <button
                                                className="remove_button"
                                                onClick={() => handleRemoveCharacter(character)}
                                                disabled={editMutation.isPending || removeMutation.isPending}
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div className="char_background_section">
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
                description="Loading characters..."
            />
        </div>
    );
}