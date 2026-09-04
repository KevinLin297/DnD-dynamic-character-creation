import './Create.css';
import React, { useState, useEffect} from 'react';
import { BiX } from 'react-icons/bi';
import ListAttr from '../components/list_attr.tsx';
import validChar from '../hooks/validChar.tsx';
import LoadingModal from '../components/loading_modal.tsx';
import  {generate_background, generate_stats,generate_appearance} from '../hooks/generate.tsx';
import api from '../../api.ts';
import { supabase } from '../supabaseClient.ts';
import type { characterInfo } from "../components/character_info.ts";
import { createEmptyChar, classOptions } from '../components/character_info.ts';

// dnd character creation
// generate str, dex, con, int, wis, cha 4d6 drop lowest more depending on level and class
// level +1 to AS 4,8,12,16,19
// hp gain per level = hit die,4 + con mod, hit die based on class, con mod based on con score, hp at level 1 = hit die + con mod 
// race, class/level, alignement, background, personality traits, Fideals, bonds, flaws
// traits - idk
// speed - 30 base + race modifiers - idk
// saving throws - prof bonus + d20 + ability modifier // fow just ability mod for now or maybe not now
// prof bonus = 2 at level 1, +  1 per every 4 levels, capped at 17 // for now no 
// skills = ability mod +  prof bonus if proficient // for now just based off ability mod


  const {
    data: {session},
  } = await supabase.auth.getSession();

export default function Create() {  
  
  // localStorage.removeItem('currChar');
  const [saveloading, setSaveLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [charInfo, setCharInfo] = useState<characterInfo>({
    id: '0',
    name: '',
    gender: '',
    type: 'Player',
    physicalDescription: '',
    background: '',
    image_url: '',
    AS: {
      strength: 0,
      dexterity: 0,
      constitution: 0,
      intelligence: 0,
      wisdom: 0,
      charisma: 0,
    },
    hp: 0,
    level: 0,
    alignment: '',
    classes: [],
    titles: [],
    races: [],
    locations: [],
  } as characterInfo)

  const [locationId, setLocationId] = useState('');
  const [locationName, setLocationName] = useState('');
  const [locationRelation, setLocationRelation] = useState('');
  const [locationBackground, setLocationBackground] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [locationError, setLocationError] = useState(''); 

  const[imageFile, setImageFile] = useState<File | null>(null);
  const[imageUrl, setImageUrl] = useState('');

  useEffect(() => {
    const savedChar = localStorage.getItem("currChar");
    if (!savedChar) {
      setCharInfo(createEmptyChar());
      } else {
      const curr_char = JSON.parse(savedChar);

      setCharInfo(curr_char);
    }
  }, []);

  const changeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    let { name, value, type} = e.target;
    if (name in charInfo.AS) {
      if (parseInt(value) > 20) {
        value = '20';
      }
      else if (value === '') {
        value = '0';
      }
      setCharInfo((prev) => ({
        ...prev,
        AS: {
          ...prev.AS,
          [name]: type === 'number' ? parseInt(value) : value,
        },
      }));
    } 
    else {
      if (name === 'level'|| name === 'hp') {
        if (parseInt(value) > 20) {
          value = '20';
        }
        else if (value === '') {
          value = '0';
        }
      }
      setCharInfo((prev) => ({ ...prev, [name]: value }));
    }
    localStorage.setItem('currChar', JSON.stringify({ ...charInfo, [name]: value }));
  }
  const selectChangeHandler = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;
    setCharInfo((prev) => ({ ...prev, [name]: value }));
    console.log ("Updated character info after select change:", { ...charInfo, [name]: value });
    localStorage.setItem('currChar', JSON.stringify({ ...charInfo, [name]: value }));
  }
  const  textareaChangeHandler = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setCharInfo((prev) => ({ ...prev, [name]: value }));
    localStorage.setItem('currChar', JSON.stringify({ ...charInfo, [name]: value }));
  }
  //might be removed
  function handleEnterKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addLocation();
    }
  }
  
  // local storage will save 1 image, then save will upload to db
  async function fileChangeHandler(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files ? e.target.files[0] : null;
    if (!file) return;

    setImageFile(file);

    const preview = URL.createObjectURL(file);
    setImageUrl(preview);

    setCharInfo((prev) => ({ ...prev, image_url: preview }));
    localStorage.setItem('currChar', JSON.stringify({ ...charInfo, image_url: preview }));
  }

  const addLocation = () => {
    console.log("Adding location:", { id: locationId, name: locationName, relation: locationRelation, background: locationBackground });
    if (locationName.trim() === '' || locationRelation.trim() === '' || locationBackground.trim() === '') {
      setLocationError('All location fields are required.');
      return; // Don't add empty locations
    }
    setLocationError('');
    charInfo.locations.push({id: locationId || '0', name: locationName, relation: locationRelation, background: locationBackground });
    localStorage.setItem('currChar', JSON.stringify(charInfo));
    console.log("Updated character info with new location:", charInfo);
    setLocationId('');
    setLocationName('');
    setLocationRelation('');
    setLocationBackground('');
  };

  const removeLocation = (index: number) => {
    const newLocations = [...charInfo.locations];
    newLocations.splice(index, 1);
    const updatedCharInfo = { ...charInfo, locations: newLocations };
    setCharInfo(updatedCharInfo);
    localStorage.setItem('currChar', JSON.stringify(updatedCharInfo));
  }

  function addToList(field: "classes" | "races" | "titles", value: string) {
    if (charInfo[field].includes(value)) {
      return;
    }
    setCharInfo((prev) => ({
      ...prev,
      [field]: [...prev[field], value],
    }));
    localStorage.setItem('currChar', JSON.stringify({
      ...charInfo,
      [field]: [...charInfo[field], value],
    }));
  }

  function removeFromList(field: "classes" | "races" | "titles", indexToRemove: number) {
    setCharInfo((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, index) => index !== indexToRemove),
    }));
    localStorage.setItem('currChar', JSON.stringify({
      ...charInfo,
      [field]: charInfo[field].filter((_, index) => index !== indexToRemove),
    }));
  }

  const reset = () => {
    console.log("character info before reset:", charInfo);
    localStorage.removeItem('currChar');
    setErrorMessage('');
    setLocationError('');
    setCharInfo(createEmptyChar());
  }

  async function handlegenerate() {
    setLoading(true);

    // generate characte based on filled out fields, any empty fields will be generated as befitting of the filled out fields, any invalidations will issue a warning and ask for confirmation prior to generation
    // validate if ability score and hp values are valid for character level
    let validationResult = validChar(charInfo.AS, charInfo.hp, charInfo.level, charInfo.classes);
    if (validationResult != "valid") {
      setErrorMessage(validationResult);
      setLoading(false); 
      return;
    }

    setErrorMessage('');
    console.log("Generating character with info:", charInfo);
    let updatedChar = { ...charInfo };

    //generate background
    if (updatedChar.name === '' || updatedChar.locations.length === 0 || updatedChar.background === ''|| updatedChar.titles.length === 0 || updatedChar.races.length === 0 || updatedChar.gender === ''|| updatedChar.alignment === ''  || updatedChar.classes.length === 0) {
      try {
        updatedChar = await generate_background(updatedChar);
      }
      catch (error) {
        console.error('Error generating character:', error);
      }
      // console.log("local storage after generation:", localStorage.getItem('currChar'));
    }

    // create stats and classes
    if(updatedChar.AS.strength === 0 || updatedChar.AS.dexterity === 0 || updatedChar.AS.constitution === 0 || updatedChar.AS.intelligence === 0 || updatedChar.AS.wisdom === 0 || updatedChar.AS.charisma === 0 || updatedChar.hp === 0) {
      try {
        updatedChar = await generate_stats(updatedChar);
      }
      catch (error) {
        console.error('Error generating character:', error);
      }
    }

    // lwok cant work rn since image gen costs money but should owrk otherwise
    if (updatedChar.image_url === '' && false) {
      console.log("attemping image generation");
      try {
        updatedChar = await generate_appearance(updatedChar);
      } catch (error) {
        console.error('Error generating character:', error);
      }
    }

    setCharInfo(updatedChar);
    localStorage.setItem('currChar', JSON.stringify(updatedChar));
    
    console.log ("Character generation complete. Updated character info:", updatedChar);
    setLoading(false);
    return;
  }
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    localStorage.setItem('currChar', JSON.stringify(charInfo));
  }

  async function save(){
    // save has to return the characters char id to update in the future
    setSaveLoading(true);
    let validationResult = validChar(charInfo.AS, charInfo.hp, charInfo.level, charInfo.classes);
    if (validationResult != "valid") {
      setErrorMessage(validationResult);
      return;
    }
    console.log("Saving character");
    // console.log("session info at time of save:", session);
    try {
      let updatedCharInfo = { ...charInfo };

      const formData = new FormData();
      formData.append('image', imageFile as Blob);
      const imageUrlFromResponse = await api.post('/api/generate/submitImage', formData,
        {
          headers: {
            Authorization: `Bearer ${session?.access_token}`,
          }
        }
      );
      updatedCharInfo.image_url = imageUrlFromResponse.data.imageUrl;

      const response = await api.post('/api/uploadCharacter', 
          updatedCharInfo,
        {
          headers: {
            Authorization: `Bearer ${session?.access_token}`,
          }
        }
      );
      setCharInfo(prev => ({ ...prev, id: response.data.char_id, locations: response.data.locations }));

      localStorage.setItem('currChar', JSON.stringify(charInfo));
      setErrorMessage('');
      setLocationError('');
      console.log(response.data.message, response.data.char_id);
    } catch (error) {
      console.error('Error saving character to database:', error);
      setErrorMessage('Failed to save character. Please try again.');
    }
    setSaveLoading(false);
    return;
  }



  return (
    <>
      <section className="create_header">
        <h2>Character Creation</h2>
        <p style = {{ width: '65vw'}}>
          Welcome to the character creation page! Here, you can create and customize your own unique character for your Dungeons & Dragons adventures. Whether you're a seasoned player or new to the game, our character creation tool will guide you through the process step by step.
        </p>
        <p style = {{ width: '65vw'}}>
          Start by choosing your character
          and class, then customize their appearance, background, and abilities. You can also select equipment and spells to make your character truly your own. Once you're satisfied with your creation, you can save it and use it in your next D&D campaign!
        </p>
      </section>
      
      <section className="create_form">
        <div className="Background_display">
          <h3>Character Info</h3>
          <p style = {{ width: '65vw'}}>
            Fill out the form below to create your character's information. Any non-filled fields will be auto generated as befitting any present fields.
          </p>
          <p style = {{ width: '65vw'}}>
            Any invalidations in character level in relation to hp or ability modifiers will issue a warning prior to generation.
            Character's level will not be modified or generated, but stat rolls and hp will be affected by level.
          </p>

          <form onSubmit={handleSubmit} className="form">
            <div className="top_form_row">
              <div className='character_form_grid'>
                <label >Character Name:</label>
                <input className='form_input' type="text" autoCorrect='off' id="name" name="name" value={charInfo.name} onChange={changeHandler}/>
                <label >Character Type:</label>
                <select className='form_input' name="type" id="type" value={charInfo.type} onChange={selectChangeHandler}>
                  <option value="Player" defaultChecked>Player</option>
                  <option value="Non-Player Enemy">Non-Player Enemy</option>
                  <option value="Non-Player Neutral">Non-Player Neutral</option>
                  <option value="Non-Player Ally">Non-Player Ally</option>
                </select>
                <label >Character Gender:</label>
                <select className='form_input' name="gender" id="gender" value={charInfo.gender} onChange={selectChangeHandler}>
                  <option value="" defaultChecked>Randomize</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non-binary">Non-Binary</option>
                </select>
                <label >Character Alignment:</label>
                <select className='form_input' name="alignment" id="alignment" value={charInfo.alignment} onChange={selectChangeHandler}>
                  <option value="" defaultChecked>Randomize</option>
                  <option value="Lawful Good">Lawful Good</option>
                  <option value="Neutral Good">Neutral Good</option>
                  <option value="Chaotic Good">Chaotic Good</option>
                  <option value="Lawful Neutral">Lawful Neutral</option>
                  <option value="True Neutral">True Neutral</option>
                  <option value="Chaotic Neutral">Chaotic Neutral</option>
                  <option value="Lawful Evil">Lawful Evil</option>
                  <option value="Neutral Evil">Neutral Evil</option>
                  <option value="Chaotic Evil">Chaotic Evil</option>
                </select>
                <label >Character Level:</label>
                <input className='form_input' type="number" id="level" name="level" value={charInfo.level} onChange={changeHandler}/>

                <label >Character HP:</label>
                <input className='form_input' type="number" id="hp" name="hp" value={charInfo.hp} onChange={changeHandler}/>
                <label >Character Strength:</label>
                <input className='form_input' type="number" id="strength" name="strength" value={String(charInfo.AS.strength)} onChange={changeHandler}/>  
                <label >Character Dexterity:</label>
                <input className='form_input' type="number" id="dexterity" name="dexterity" value={String(charInfo.AS.dexterity)} onChange={changeHandler}/>
                <label >Character Constitution:</label>
                <input className='form_input' type="number" id="constitution" name="constitution" value={String(charInfo.AS.constitution)} onChange={changeHandler}/>
                <label >Character Intelligence:</label>
                <input className='form_input' type="number" id="intelligence" name="intelligence" value={String(charInfo.AS.intelligence)} onChange={changeHandler}/>
                <label >Character Wisdom:</label>
                <input className='form_input' type="number" id="wisdom" name="wisdom" value={String(charInfo.AS.wisdom)} onChange={changeHandler}/>
                <label >Character Charisma:</label>
                <input className='form_input' type="number" id="charisma" name="charisma" value={String(charInfo.AS.charisma)} onChange={changeHandler}/>
                {errorMessage && <p className="error_message_grid">{errorMessage}</p>}
              </div>

                <div className='create_appearance'>
                  <h3>Appearance</h3>
                  <div className="appearance_display">
                    {charInfo.image_url !== '' ? (
                      <img src={charInfo.image_url} alt="Character" className="character_image" />
                    ) : (
                      <div className="placeholder_image">Character will be generated based of your character info, even without description. File upload without description will not cause generation. The image will only be generated if there is no current image.</div>
                    )
                    }
                  </div>
                  
                  <textarea 
                    className='appearance_input'
                    name="physicalDescription"
                    value={charInfo.physicalDescription}
                    onChange={(e) => textareaChangeHandler(e)}
                    placeholder="Describe your character's appearance, character limit 500"
                  />
                  <div style = {{display: 'flex', flexDirection: 'row', alignItems: 'center'}}>
                  <input className='appearance_file' type="file" id="avatar" name="avatar" accept="image/*" onChange={(e) => fileChangeHandler(e)}/>
                  <button type="button" onClick={() => setCharInfo((prev) => ({ ...prev, image_url: '' }))} className='button'>Remove Image</button>
                  </div>
                </div>
            </div>

            <div className="background_group">
              <h3>Background</h3>
              <textarea                
                className='background_input'
                name="background"
                value={charInfo.background}
                onChange={(e) => {
                  textareaChangeHandler(e);
                }}
                placeholder="Describe your character's background, character limit 500"
              />
            </div>
            <div className="list_attr_group">
              <ListAttr
                label="Class"
                inputType="select"
                options={classOptions}
                values={charInfo.classes}
                onAdd={(value) => addToList("classes", value)}
                onRemove={(index) => removeFromList("classes", index)}
              />

              <ListAttr
                label="Race"
                inputType="text"
                placeholder="Race"
                values={charInfo.races}
                onAdd={(value) => addToList("races", value)}
                onRemove={(index) => removeFromList("races", index)}
              />

              <ListAttr
                label="Title"
                inputType="text"
                placeholder="Title"
                values={charInfo.titles}
                onAdd={(value) => addToList("titles", value)}
                onRemove={(index) => removeFromList("titles", index)}
              />
            </div>

            <section className="locations_section">
            <h3>Locations</h3>
            {locationError && <p className="error_message">{locationError}</p>}
            <table className="locations_table">
              <thead>
                <tr className="location_input_row">
                  <td>
                    <input
                      name="locationName"
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      onKeyDown={handleEnterKey}
                      placeholder="Name"
                    />
                  </td>

                  <td>
                    <textarea
                      name="locationRelation"
                      value={locationRelation}
                      onChange={(e) => setLocationRelation(e.target.value)}
                      placeholder="Relation, character limit 250"
                    />
                  </td>

                  <td>
                    <textarea
                      name="locationBackground"
                      value={locationBackground}
                      onChange={(e) => setLocationBackground(e.target.value)}
                      placeholder="Background, character limit 250"
                    />
                  </td>

                  <td>
                    <button type="button" onClick={addLocation}>
                      Add
                    </button>
                  </td>
                  <td></td>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <th>Name</th>
                  <th>Relation</th>
                  <th>Background</th>
                  <th>Remove</th>
                  <th>Edit</th>
                </tr>

                {charInfo.locations.map((location, index) => (
                  <tr key={index}>
                    <td>{location.name}</td>
                    <td>{location.relation}</td>
                    <td>{location.background}</td>
                    <td>
                      <button type="button" className="remove_button" onClick={() => removeLocation(index)}>
                        <BiX className='xicon'/>  
                      </button>
                    </td>
                    <td>  
                      <button type="button" className="edit_button" onClick={() => {
                        setLocationName(location.name);
                        setLocationRelation(location.relation);
                        setLocationBackground(location.background);
                        setLocationId(String(location.id));
                        removeLocation(index);
                      }}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

              <div style = {{display: 'flex', flexDirection: 'row', justifyContent: 'center', marginTop: '20px', gap: '20px'}}>
                <button type="submit" onClick={() => save()} className='button'>Save</button>
                <button type="submit" onClick={() => handlegenerate()} className='button'>Generate</button>
                <button type='reset' onClick={() => reset()} className='button'>Reset</button>
              </div>

          </form>
        </div>
      </section>
      <LoadingModal isOpen={loading} description="Generating character..." />
      <LoadingModal isOpen={saveloading} description="Saving character..." />
    </>
  )
}