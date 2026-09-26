import './Create.css';
import React, { useEffect, useReducer, useState } from 'react';
import { BiX } from 'react-icons/bi';
import ListAttr from '../components/list_attr.tsx';
import validChar from '../hooks/validChar.tsx';
import LoadingModal from '../components/loading_modal.tsx';
import { runGenerationWorkflow, type InfoKind } from '../hooks/generate.tsx';
import type { AbilityName, EditableInfo, InventoryItem, NpcAction, NpcField, PlayerAction, PlayerField } from '../components/player_info.ts';
import { classOptions, npcTypeOptions, spellLevels } from '../components/player_info.ts';
import PopupModal from '../components/popup_modal.tsx';
import { useSavePlayerMutation } from '../hooks/usePlayers.ts';
import { useSaveNpcMutation } from '../hooks/useNpcs.ts';
import {
  npcReducer,
  normalizeNpc,
  normalizePlayer,
  playerReducer,
  sanitizeNpcForStorage,
  sanitizePlayerForStorage,
} from '../reducers/infoReducer.ts';
import { imageFileError, itemError as validateItem, locationError as validateLocation, normalizeItem, VALIDATION_LIMITS } from '../validation/character.ts';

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


type CreatePageProps = { kind: InfoKind };

export function CreatePage({ kind }: CreatePageProps) {
  const isNpc = kind === 'npcs';
  const storageKey = isNpc ? 'npcDraft' : 'playerDraft';
  const editableInfoFields: (PlayerField | NpcField)[] = [
    'name',
    'gender',
    'physical_description',
    'background',
    'image_url',
    'image_path',
    'current_hp',
    'max_hp',
    'level',
    'alignment',
    ...(isNpc ? ['type' as const] : []),
  ];

  const isInfoField = (value: string): value is PlayerField | NpcField => {
    return editableInfoFields.includes(value as PlayerField | NpcField);
  };

  const savePlayerMutation = useSavePlayerMutation();
  const saveNpcMutation = useSaveNpcMutation();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [popup, setpopup] = useState(false);
  const [popupMessage, setpopupMessage] = useState('');
  const reduceInfo = (state: EditableInfo, action: PlayerAction | NpcAction): EditableInfo => (
    isNpc
      ? npcReducer(state as ReturnType<typeof normalizeNpc>, action as NpcAction)
      : playerReducer(state, action as PlayerAction)
  );
  const normalizeInfo = (value: Partial<EditableInfo> | undefined): EditableInfo => (
    isNpc ? normalizeNpc(value) : normalizePlayer(value)
  );
  const sanitizeInfo = (value: EditableInfo): EditableInfo => (
    isNpc ? sanitizeNpcForStorage(normalizeNpc(value)) : sanitizePlayerForStorage(normalizePlayer(value))
  );
  const [charInfo, dispatch] = useReducer(reduceInfo, undefined, (): EditableInfo => {
    const storedInfo = localStorage.getItem(storageKey);
    if (storedInfo) {
      try {
        const parsedInfo = JSON.parse(storedInfo) as EditableInfo;
        if (parsedInfo && typeof parsedInfo === 'object') {
          return normalizeInfo(parsedInfo);
        }
      } catch (error) {
        console.error('Error parsing stored draft:', error);
      }
    }
    return normalizeInfo(undefined);
  });

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const [locationId, setLocationId] = useState('');
  const [locationName, setLocationName] = useState('');
  const [locationRelation, setLocationRelation] = useState('');
  const [locationBackground, setLocationBackground] = useState('');
  const [editingLocationClientId, setEditingLocationClientId] = useState('');

  const [locationError, setLocationError] = useState(''); 
  const emptyItem = (): InventoryItem => normalizeItem();
  const [itemDraft, setItemDraft] = useState<InventoryItem>(emptyItem);
  const [editingItemClientId, setEditingItemClientId] = useState('');
  const [inventoryError, setInventoryError] = useState('');

  const[imageFile, setImageFile] = useState<File | null>(null);
  const saveloading = savePlayerMutation.isPending || saveNpcMutation.isPending;

  useEffect(() => {
    const storedInfo = isNpc
      ? sanitizeNpcForStorage(normalizeNpc(charInfo))
      : sanitizePlayerForStorage(normalizePlayer(charInfo));
    localStorage.setItem(storageKey, JSON.stringify(storedInfo));
  }, [charInfo, isNpc, storageKey]);

  useEffect(() => {
    return () => {
      if (previewImageUrl) {
        URL.revokeObjectURL(previewImageUrl);
      }
    };
  }, [previewImageUrl]);

  const changeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, type } = e.target;
    let { value } = e.target;
    if (['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(name)) {
      if (parseInt(value) > 20) {
        value = '20';
      }
      else if (value === '') {
        value = '0';
      }
      dispatch({
        type: 'SET_ABILITY',
        ability: name as AbilityName,
        value: type === 'number' ? parseInt(value) : Number(value),
      });
    } 
    else {
      if (name === 'level'|| name === 'current_hp' || name === 'max_hp') {
        const maximum = name === 'level' ? 20 : VALIDATION_LIMITS.hp;
        if (parseInt(value) > maximum) {
          value = String(maximum);
        }
        else if (value === '') {
          value = '0';
        }
        if (isInfoField(name)) {
          dispatch({
            type: 'SET_FIELD',
            field: name,
            value: parseInt(value),
          });
        }
        return;
      }
      if (isInfoField(name)) {
        dispatch({
          type: 'SET_FIELD',
          field: name,
          value,
        });
      }
    }
  }

  const selectChangeHandler = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (isInfoField(name)) {
      dispatch({ type: 'SET_FIELD', field: name, value });
    }
  }

  const  textareaChangeHandler = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (isInfoField(name)) {
      dispatch({ type: 'SET_FIELD', field: name, value });
    }
  }
  //might be removed
  function handleEnterKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addLocation();
    }
  }

  function failPop( msg: string) {
    setSuccess(false);
    setpopup(true);
    setpopupMessage(msg);
  }

  function successPop( msg: string) {
    setSuccess(true);
    setpopup(true);
    setpopupMessage(msg);
  }

  // local storage will save 1 image, then save will upload to db
  async function fileChangeHandler(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files ? e.target.files[0] : null;
    if (!file) return;
    const error = imageFileError(file);
    if (error) {
      failPop(error);
      e.target.value = '';
      return;
    }

    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
    }

    setImageFile(file);
    setPreviewImageUrl(URL.createObjectURL(file));
  }

  const addLocation = () => {
    const error = validateLocation({ name: locationName, relation: locationRelation, background: locationBackground });
    if (error) {
      setLocationError(error);
      setpopupMessage(error);
      return;
    }

    setLocationError('');
    if (editingLocationClientId) {
      dispatch({
        type: 'UPDATE_LOCATION',
        location: {
          id: locationId,
          clientId: editingLocationClientId,
          name: locationName,
          relation: locationRelation,
          background: locationBackground,
        },
      });
      setEditingLocationClientId('');
    } else {
      dispatch({
        type: 'ADD_LOCATION',
        location: {
          id: locationId,
          clientId: '',
          name: locationName,
          relation: locationRelation,
          background: locationBackground,
        },
      });
    }

    setLocationId('');
    setLocationName('');
    setLocationRelation('');
    setLocationBackground('');
  };

  const removeLocation = (clientId: string) => {
    dispatch({ type: 'REMOVE_LOCATION', clientId });
  }

  const saveItemDraft = () => {
    const item = normalizeItem(itemDraft);
    const error = validateItem(item);
    if (error) { setInventoryError(error); return; }
    dispatch({ type: editingItemClientId ? 'UPDATE_ITEM' : 'ADD_ITEM', item } as PlayerAction | NpcAction);
    setItemDraft(emptyItem());
    setEditingItemClientId('');
    setInventoryError('');
  };

  const updateItemNumber = (field: keyof InventoryItem, value: string) => {
    setItemDraft((current) => ({ ...current, [field]: Number(value) }));
  };

  function addToList(field: "classes" | "races" | "titles" | "statuses", value: string) {
    dispatch({ type: 'ADD_LIST_ITEM', field, value });
  }

  function removeFromList(field: "classes" | "races" | "titles" | "statuses", indexToRemove: number) {
    dispatch({ type: 'REMOVE_LIST_ITEM', field, index: indexToRemove });
  }

  const reset = () => {
    console.log("character info before reset:", charInfo);
    localStorage.removeItem(storageKey);
    setLocationError('');
    setpopupMessage('');
    setEditingLocationClientId('');
    setLocationId('');
    setLocationName('');
    setLocationRelation('');
    setLocationBackground('');
    setItemDraft(emptyItem());
    setEditingItemClientId('');
    setInventoryError('');
    setImageFile(null);
    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
      setPreviewImageUrl(null);
    }
    dispatch({ type: 'RESET' });
  }

  async function handlegenerate() {
    setLoading(true);

    // generate characte based on filled out fields, any empty fields will be generated as befitting of the filled out fields, any invalidations will issue a warning and ask for confirmation prior to generation
    // validate if ability score and hp values are valid for character level
    const validationResult = validChar(charInfo, charInfo.max_hp, charInfo.level, charInfo.classes);
    if (validationResult != "valid") {
      failPop(`Character generation failed: ${validationResult}. Please fix the errors and try again.`);
      setLoading(false); 
      return;
    }

    await runGenerationWorkflow({
      info: charInfo,
      kind,
      onFailure: failPop,
      onSuccess: (updatedInfo) => {
        dispatch({ type: 'REPLACE', info: normalizeInfo(updatedInfo) } as PlayerAction | NpcAction);
        successPop('Character generation complete!');
      },
    });

    setLoading(false);
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    localStorage.setItem(storageKey, JSON.stringify(sanitizeInfo(charInfo)));
  }

  async function save(){
    // save has to return the characters char id to update in the future
    const validationResult = validChar(charInfo, charInfo.max_hp, charInfo.level, charInfo.classes);
    if (charInfo.current_hp > charInfo.max_hp) {
      failPop('Failed to save character: Current HP cannot exceed Max HP.');
      return;
    }
    if (validationResult != "valid") {
      failPop(`Failed to save character: ${validationResult}. Please fix the errors and try again.`);
      return;
    }

    try {
      const savedInfo = isNpc
        ? await saveNpcMutation.mutateAsync({ npc: normalizeNpc(charInfo), imageFile })
        : await savePlayerMutation.mutateAsync({ player: normalizePlayer(charInfo), imageFile });

      dispatch({ type: 'REPLACE', info: savedInfo } as PlayerAction | NpcAction);
      setImageFile(null);
      if (previewImageUrl) {
        URL.revokeObjectURL(previewImageUrl);
        setPreviewImageUrl(null);
      }

      localStorage.setItem(storageKey, JSON.stringify(sanitizeInfo(savedInfo)));

      setLocationError('');
      successPop('Character saved successfully!');
    }
    catch (error) {
      failPop('Failed to save character. Please try again.');
      console.error('Error saving character to database:', error);
    }
    return;
  }

  return (
    <>
      <section className="create-header">
        <h2>{isNpc ? 'NPC Creation' : 'Player Creation'}</h2>
        <p className="create-intro-copy">
          Welcome to the character creation page! Here, you can create and customize your own unique character for your Dungeons & Dragons adventures. Whether you're a seasoned player or new to the game, our character creation tool will guide you through the process step by step.
        </p>
        <p className="create-intro-copy">
          Start by choosing your character
          and class, then customize their appearance, background, and abilities. You can also select equipment and spells to make your character truly your own. Once you're satisfied with your creation, you can save it and use it in your next D&D campaign!
        </p>
      </section>
      
      <section className="create-form">
        <div className="background-display">
          <h3>{isNpc ? 'NPC Info' : 'Player Info'}</h3>
          <p className="create-instructions">
            Fill out the form below to create your character. Generate can fill missing background details and stats; portraits are uploaded manually.
          </p>
          <p className="create-instructions">
            Any invalidations in character level in relation to hp or ability modifiers will issue a warning prior to generation.
            Character's level will not be modified or generated, but stat rolls and hp will be affected by level.
          </p>

          <form onSubmit={handleSubmit} className="form">
            <div className="top-form-row">
              <div className='character-form-grid'>
                <label >Character Name:</label>
                <input className='form-input' type="text" autoCorrect='off' maxLength={VALIDATION_LIMITS.shortText} id="name" name="name" value={charInfo.name} onChange={changeHandler}/>
                {isNpc && 'type' in charInfo && (
                  <>
                    <label>NPC Type:</label>
                    <select className='form-input' name="type" id="type" value={charInfo.type} onChange={selectChangeHandler}>
                      {npcTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select>
                  </>
                )}
                <label >Character Gender:</label>
                <select className='form-input' name="gender" id="gender" value={charInfo.gender} onChange={selectChangeHandler}>
                  <option value="" defaultChecked>Randomize</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non-binary">Non-Binary</option>
                </select>
                <label >Character Alignment:</label>
                <select className='form-input' name="alignment" id="alignment" value={charInfo.alignment} onChange={selectChangeHandler}>
                  <option value="" defaultChecked>Randomize</option>
                  <option value="lawful good">Lawful Good</option>
                  <option value="neutral good">Neutral Good</option>
                  <option value="chaotic good">Chaotic Good</option>
                  <option value="lawful neutral">Lawful Neutral</option>
                  <option value="true neutral">True Neutral</option>
                  <option value="chaotic neutral">Chaotic Neutral</option>
                  <option value="lawful evil">Lawful Evil</option>
                  <option value="neutral evil">Neutral Evil</option>
                  <option value="Chaotic Evil">Chaotic Evil</option>
                </select>
                <label >Character Level:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="level" name="level" value={charInfo.level} onChange={changeHandler}/>

                <label>Current HP:</label>
                <input className='form-input' type="number" min="0" max={charInfo.max_hp} step="1" id="current_hp" name="current_hp" value={charInfo.current_hp} onChange={changeHandler}/>
                <label>Max HP:</label>
                <input className='form-input' type="number" min="0" max={VALIDATION_LIMITS.hp} step="1" id="max_hp" name="max_hp" value={charInfo.max_hp} onChange={changeHandler}/>
                <label >Character Strength:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="str" name="str" value={String(charInfo.str)} onChange={changeHandler}/>
                <label >Character Dexterity:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="dex" name="dex" value={String(charInfo.dex)} onChange={changeHandler}/>
                <label >Character Constitution:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="con" name="con" value={String(charInfo.con)} onChange={changeHandler}/>
                <label >Character Intelligence:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="int" name="int" value={String(charInfo.int)} onChange={changeHandler}/>
                <label >Character Wisdom:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="wis" name="wis" value={String(charInfo.wis)} onChange={changeHandler}/>
                <label >Character Charisma:</label>
                <input className='form-input' type="number" min="0" max="20" step="1" id="cha" name="cha" value={String(charInfo.cha)} onChange={changeHandler}/>
              </div>

                <div className='create-appearance'>
                  <h3>Appearance</h3>
                  <div className="appearance-display">
                    {(previewImageUrl || charInfo.image_url) !== '' ? (
                      <img src={previewImageUrl || charInfo.image_url} alt="Character" className="create-character-image" />
                    ) : (
                      <div className="placeholder-image">Upload a portrait for this character.</div>
                    )
                    }
                  </div>
                  
                  <textarea 
                    className='appearance-input'
                    name="physical_description"
                    maxLength={VALIDATION_LIMITS.text}
                    value={charInfo.physical_description}
                    onChange={(e) => textareaChangeHandler(e)}
                    placeholder="Describe your character's appearance, character limit 500"
                  />
                  <div className="appearance-file-actions">
                    <input className='appearance-file' type="file" id="avatar" name="avatar" accept="image/jpeg,image/png,image/gif,image/webp" onChange={(e) => fileChangeHandler(e)}/>
                    <button
                      disabled={saveloading || loading}
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        if (previewImageUrl) {
                          URL.revokeObjectURL(previewImageUrl);
                          setPreviewImageUrl(null);
                        }
                        dispatch({ type: 'SET_FIELD', field: 'image_url', value: '' });
                        dispatch({ type: 'SET_FIELD', field: 'image_path', value: '' });
                      }}
                      className='button appearance-remove-button'
                    >
                      Remove Image
                    </button>
                  </div>
                </div>
            </div>

            <div className="background-group">
              <h3>Background</h3>
              <textarea                
                className='background-input'
                name="background"
                maxLength={VALIDATION_LIMITS.text}
                value={charInfo.background}
                onChange={(e) => {
                  textareaChangeHandler(e);
                }}
                placeholder="Describe your character's background, character limit 500"
              />
            </div>
            <div className="list-attr-group">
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

              <ListAttr
                label="Status"
                inputType="text"
                placeholder="Status"
                values={charInfo.statuses}
                onAdd={(value) => addToList("statuses", value)}
                onRemove={(index) => removeFromList("statuses", index)}
              />
            </div>

            <section className="spell-slots-section">
              <h3>Spell Slots</h3>
              <div className="spell-slot-grid">
                {spellLevels.map((spellLevel) => (
                  <label key={spellLevel}>Level {spellLevel}
                    <input
                      className="form-input"
                      type="number"
                      min="0"
                      max={VALIDATION_LIMITS.spellSlots}
                      value={charInfo.spell_slots[spellLevel]}
                      onChange={(event) => dispatch({ type: 'SET_SPELL_SLOT', level: spellLevel, value: Math.max(0, Math.min(VALIDATION_LIMITS.spellSlots, Number(event.target.value) || 0)) })}
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="locations-section">
            <h3>Locations</h3>
            {locationError && <p className="error-message">{locationError}</p>}
            <table className="locations-table">
              <colgroup>
                <col className="location-content-column" />
                <col className="location-content-column" />
                <col className="location-content-column" />
                <col className="location-action-column" />
                <col className="location-action-column" />
              </colgroup>
              <thead>
                <tr className="location-input-row">
                  <td>
                    <textarea
                      name="locationName"
                      maxLength={VALIDATION_LIMITS.shortText}
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      onKeyDown={handleEnterKey}
                      placeholder="Name"
                    />
                  </td>

                  <td>
                    <textarea
                      name="locationRelation"
                      maxLength={VALIDATION_LIMITS.locationText}
                      value={locationRelation}
                      onChange={(e) => setLocationRelation(e.target.value)}
                      placeholder="Relation, character limit 250"
                    />
                  </td>

                  <td>
                    <textarea
                      name="locationBackground"
                      maxLength={VALIDATION_LIMITS.locationText}
                      value={locationBackground}
                      onChange={(e) => setLocationBackground(e.target.value)}
                      placeholder="Background, character limit 250"
                    />
                  </td>

                  <td colSpan={2} className="location-add-cell">
                    <button className="location-add-button" disabled={saveloading || loading} type="button" onClick={addLocation}>
                      Add
                    </button>
                  </td>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <th>Name</th>
                  <th>Relation</th>
                  <th>Background</th>
                  <th className="location-action-heading">Remove</th>
                  <th className="location-action-heading">Edit</th>
                </tr>

                {charInfo.locations.map((location) => (
                  <tr key={location.clientId}>
                    <td>{location.name}</td>
                    <td>{location.relation}</td>
                    <td>{location.background}</td>
                    <td className="location-action-cell">
                      <button disabled={saveloading || loading} type="button" className="location-row-action remove-button" aria-label={`Remove ${location.name}`} onClick={() => removeLocation(location.clientId)}>
                        <BiX className='xicon'/>  
                      </button>
                    </td>
                    <td className="location-action-cell">
                      <button disabled={saveloading || loading} type="button" className="location-row-action edit-button" onClick={() => {
                        setLocationName(location.name);
                        setLocationRelation(location.relation);
                        setLocationBackground(location.background);
                        setLocationId(String(location.id || ''));
                        setEditingLocationClientId(location.clientId);
                      }}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="inventory-section">
            <h3>Inventory</h3>
            {inventoryError && <p className="error-message">{inventoryError}</p>}
            <div className="inventory-editor">
              <input className="form-input" maxLength={VALIDATION_LIMITS.shortText} placeholder="Item name" value={itemDraft.name} onChange={(event) => setItemDraft((item) => ({ ...item, name: event.target.value }))} />
              <input className="form-input" maxLength={VALIDATION_LIMITS.shortText} placeholder="Item type" value={itemDraft.item_type} onChange={(event) => setItemDraft((item) => ({ ...item, item_type: event.target.value }))} />
              {(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((ability) => (
                <label key={ability}>{ability.toUpperCase()} modifier
                  <input className="form-input" type="number" min={-VALIDATION_LIMITS.modifier} max={VALIDATION_LIMITS.modifier} value={itemDraft[`${ability}_modifier`]} onChange={(event) => updateItemNumber(`${ability}_modifier`, event.target.value)} />
                </label>
              ))}
              <label>Effectiveness
                <input className="form-input" type="number" min="0" max={VALIDATION_LIMITS.effectiveness} value={itemDraft.effectiveness} onChange={(event) => updateItemNumber('effectiveness', event.target.value)} />
              </label>
              <button className="button" disabled={saveloading || loading} type="button" onClick={saveItemDraft}>{editingItemClientId ? 'Update Item' : 'Add Item'}</button>
            </div>
            {charInfo.inventory.length === 0 ? <p>No inventory items.</p> : (
              <div className="inventory-list">
                {charInfo.inventory.map((item) => (
                  <article className="inventory-card" key={item.clientId}>
                    <strong>{item.name}</strong> <span>({item.item_type})</span>
                    <p>Effectiveness: {item.effectiveness}</p>
                    <p>{(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((ability) => `${ability.toUpperCase()} ${item[`${ability}_modifier`] >= 0 ? '+' : ''}${item[`${ability}_modifier`]}`).join(' · ')}</p>
                    <button type="button" disabled={saveloading || loading} onClick={() => { setItemDraft(item); setEditingItemClientId(item.clientId); }}>Edit</button>
                    <button type="button" disabled={saveloading || loading} onClick={() => dispatch({ type: 'REMOVE_ITEM', clientId: item.clientId })}>Remove</button>
                  </article>
                ))}
              </div>
            )}
          </section>

              <div className="create-form-actions">
                <button disabled={saveloading || loading} type="button" onClick={() => save()} className='button'>{saveloading ? "Saving..." : "Save"}</button>
                <button disabled={saveloading || loading} type="button" onClick={() => handlegenerate()} className='button'>{loading ? "Generating..." : "Generate"}</button>
                <button disabled={saveloading || loading} type='reset' onClick={() => reset()} className='button'>Reset</button>
              </div>

          </form>
        </div>
      </section>
      <LoadingModal isOpen={loading} description="Generating character..." />
      <LoadingModal isOpen={saveloading} description="Saving character..." />
      <PopupModal isOpen={popup} isSuccess={success} message={popupMessage} onClose={() => setpopup(false)} />
    </>
  )
}

export default function Create() {
  return <CreatePage kind="players" />;
}
