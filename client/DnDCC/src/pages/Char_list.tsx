import { useEffect, useState } from "react";

type characterInfo = {
    name: string,
    gender: string,
    type: string,
    physicalDescription: string,
    background: string,
    image_url: string,
    AS:{
        strength: number,
        dexterity: number,
        constitution: number,
        intelligence: number,
        wisdom: number,
        charisma: number,
    },
    hp: number,
    level: number,
    alignment: string,
    classes: string[],
    titles: string[],
    races: string[],
    locations: {
        name: string,
        relation: string,
        background: string,
    }[],
}

function getCharacters(): characterInfo[] {
  try {
    const stored = localStorage.getItem("characters");

    if (!stored) return [];

    const parsed = JSON.parse(stored);

    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (parsed && typeof parsed === "object") {
      return [parsed];
    }

    return [];
  } catch (error) {
    console.error("Failed to parse characters from localStorage:", error);
    return [];
  }
}


export default function Char_list() {
    const [charlist, setCharlist] = useState<characterInfo[]>(getCharacters());

    useEffect(() => {
    setCharlist(getCharacters());
    }, []);
    console.log(charlist);
    return (
        <div className="char_list">  
        <section id="char_list">
            <h2>Character List</h2>
            <p>
                Welcome to the character list page! Here, you can view and manage all of your created characters for your Dungeons & Dragons adventures. Whether you're looking to review your characters' stats, update their information, or delete characters you no longer need, this is the place to do it.
            </p>
            <p>
                You can click on any character to view their details, including their race, class, abilities, equipment, and spells. You can also edit their information or delete them from your list. Keep track of all your characters in one convenient location and easily access them for your next D&D campaign!
            </p>
        </section>

        <section className="char_list_section">
            {charlist.length === 0 ? (
            <p className="empty_message">No characters found.</p>
            ) : (
            <div className="char_grid">
                {charlist.map((character, index) => (
                <div className="char_card" key={index}>
                    <div className="char_image_box">
                    {character.image_url ? (
                        <img
                        src={character.image_url}
                        alt={character.name}
                        className="char_image"
                        />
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
                        {character.classes?.length
                        ? character.classes.join(", ")
                        : "Unknown"}
                    </p>

                    <p>
                        <strong>Level:</strong> {character.level || 1}
                    </p>

                    <p>
                        <strong>Alignment:</strong>{" "}
                        {character.alignment || "Unknown"}
                    </p>

                    {character.background && (
                        <p className="char_background">
                        {character.background.slice(0, 120)}...
                        </p>
                    )}
                    </div>
                </div>
                ))}
            </div>
            )}
        </section>
        </div>
    )
}