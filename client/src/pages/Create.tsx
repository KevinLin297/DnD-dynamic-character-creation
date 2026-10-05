import './Create.css';
import React, { useEffect, useReducer, useState } from 'react';
import axios from 'axios';
import { BiX } from 'react-icons/bi';
import ListAttr from '../components/list_attr.tsx';
import validChar from '../hooks/validChar.tsx';
import LoadingModal from '../components/loading_modal.tsx';
import { runGenerationWorkflow, type InfoKind } from '../hooks/generate.tsx';
import type { AbilityName, EditableInfo, InventoryItem, NpcAction, NpcField, PlayerAction, PlayerField } from '../components/player_info.ts';
import { classOptions, itemTypeOptions, npcTypeOptions, spellLevels } from '../components/player_info.ts';
import PopupModal from '../components/popup_modal.tsx';
import EntryListEditor, { type NameDescriptionEntry } from '../components/EntryListEditor.tsx';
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
import { imageFileError, itemError as validateItem, locationError as validateLocation, normalizeItem, normalizeSkill, parseEffectivenessInput, VALIDATION_LIMITS } from '../validation/character.ts';
import { abilityModifier, signed } from '../components/playTools.ts';
import ItemTypeIcon from '../components/ItemTypeIcon.tsx';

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
const abilityFields: { key: AbilityName; label: string }[] = [
  { key: 'str', label: 'Strength' },
  { key: 'dex', label: 'Dexterity' },
  { key: 'con', label: 'Constitution' },
  { key: 'int', label: 'Intelligence' },
  { key: 'wis', label: 'Wisdom' },
  { key: 'cha', label: 'Charisma' },
];

function rollAbilityScore() {
  const rolls = Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1).sort((a, b) => a - b);
  return rolls.slice(1).reduce((total, roll) => total + roll, 0);
}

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
  const [effectivenessText, setEffectivenessText] = useState('0');
  const [editingItemClientId, setEditingItemClientId] = useState('');
  const [inventoryError, setInventoryError] = useState('');
  const [entryEditorReset, setEntryEditorReset] = useState(0);

  const[imageFile, setImageFile] = useState<File | null>(null);
  const saveloading = savePlayerMutation.isPending || saveNpcMutation.isPending;

  const rollAllAbilities = () => {
    for (const ability of abilityFields) {
      dispatch({ type: 'SET_ABILITY', ability: ability.key, value: rollAbilityScore() });
    }
  };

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
    const effectiveness = parseEffectivenessInput(effectivenessText);
    if (effectiveness === null) {
      setInventoryError(`Effectiveness must be a whole number from 0 to ${VALIDATION_LIMITS.effectiveness}.`);
      return;
    }
    const item = normalizeItem({ ...itemDraft, effectiveness });
    const error = validateItem(item);
    if (error) { setInventoryError(error); return; }
    if (!editingItemClientId && charInfo.inventory.length >= VALIDATION_LIMITS.items) {
      setInventoryError(`Inventory supports up to ${VALIDATION_LIMITS.items} items.`);
      return;
    }
    dispatch({ type: editingItemClientId ? 'UPDATE_ITEM' : 'ADD_ITEM', item } as PlayerAction | NpcAction);
    setItemDraft(emptyItem());
    setEffectivenessText('0');
    setEditingItemClientId('');
    setInventoryError('');
  };

  const updateItemNumber = (field: keyof InventoryItem, value: string) => {
    setItemDraft((current) => ({ ...current, [field]: Number(value) }));
  };

  const editItem = (item: InventoryItem) => {
    setItemDraft({ ...item });
    setEffectivenessText(String(item.effectiveness));
    setEditingItemClientId(item.clientId);
    setInventoryError('');
  };

  const cancelItemEdit = () => {
    setItemDraft(emptyItem());
    setEffectivenessText('0');
    setEditingItemClientId('');
    setInventoryError('');
  };

  const removeItem = (clientId: string) => {
    dispatch({ type: 'REMOVE_ITEM', clientId });
    if (editingItemClientId === clientId) {
      setItemDraft(emptyItem());
      setEffectivenessText('0');
      setEditingItemClientId('');
      setInventoryError('');
    }
  };

  const addSkill = (entry: NameDescriptionEntry) => {
    dispatch({ type: 'ADD_SKILL', skill: normalizeSkill(entry) } as PlayerAction | NpcAction);
  };

  const removeSkill = (clientId: string) => {
    dispatch({ type: 'REMOVE_SKILL', clientId } as PlayerAction | NpcAction);
  };

  const addStatus = (entry: NameDescriptionEntry) => {
    dispatch({
      type: 'ADD_STATUS',
      status: {
        clientId: entry.clientId,
        name: entry.name,
        str_modifier: entry.str_modifier,
        dex_modifier: entry.dex_modifier,
        con_modifier: entry.con_modifier,
        int_modifier: entry.int_modifier,
        wis_modifier: entry.wis_modifier,
        cha_modifier: entry.cha_modifier,
      },
    } as PlayerAction | NpcAction);
  };

  const removeStatus = (clientId: string) => {
    dispatch({ type: 'REMOVE_STATUS', clientId } as PlayerAction | NpcAction);
  };

  function addToList(field: "classes" | "races" | "titles", value: string) {
    dispatch({ type: 'ADD_LIST_ITEM', field, value });
  }

  function removeFromList(field: "classes" | "races" | "titles", indexToRemove: number) {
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
    setEffectivenessText('0');
    setEditingItemClientId('');
    setInventoryError('');
    setEntryEditorReset((version) => version + 1);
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
      const serverMessage = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
        ? error.response.data.error
        : 'Please try again.';
      failPop(`Failed to save character: ${serverMessage}`);
      console.error('Error saving character to database:', error);
    }
    return;
  }

  return (
    <>
      <section className="create-header">
        <h2>{isNpc ? 'NPC Creation' : 'Player Creation'}</h2>
        <p className="create-intro-copy">
          Build the identity, abilities, story, powers, connections, and equipment needed for a play-ready {isNpc ? 'NPC' : 'character'}. Your draft is saved in this browser while you work.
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

          <aside className="create-overview" aria-label="Creation sections">
            <div>
              <p className="create-eyebrow">Creation guide</p>
              <h3>Build a complete sheet</h3>
              <p>Move through each section in any order. Required identity fields, rich story details, and play tools all save together.</p>
            </div>
            <nav className="create-section-nav" aria-label="Jump to a creation section">
              <a href="#create-identity">Identity &amp; abilities</a>
              <a href="#create-story">Story &amp; traits</a>
              <a href="#create-powers">Skills &amp; spells</a>
              <a href="#create-locations">Locations</a>
              <a href="#create-inventory">Inventory</a>
            </nav>
          </aside>

          <form onSubmit={handleSubmit} className="form">
            <div className="top-form-row" id="create-identity">
              <div className='character-form-grid'>
                <div className="character-form-heading">
                  <p className="create-eyebrow">Core sheet</p>
                  <h3>Identity &amp; abilities</h3>
                  <button className="ability-roll-button" disabled={saveloading || loading} type="button" onClick={rollAllAbilities}>Roll all abilities</button>
                  <small>Uses 4d6 and drops the lowest die for each score.</small>
                </div>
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
                {abilityFields.map(({ key, label }) => (
                  <React.Fragment key={key}>
                    <label htmlFor={key}>Character {label}:</label>
                    <div className="ability-input-row">
                      <input className='form-input' type="number" min="0" max="20" step="1" id={key} name={key} value={String(charInfo[key])} onChange={changeHandler}/>
                      <output htmlFor={key} aria-label={`${label} modifier`}>{signed(abilityModifier(charInfo[key]))}</output>
                    </div>
                  </React.Fragment>
                ))}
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

            <div className="background-group" id="create-story">
              <h3>Background</h3>
              <p>Capture motivations, important history, bonds, ideals, and personality details that should influence play.</p>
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
            <div className="list-attr-group" aria-label="Character traits">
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

            <div className="name-description-sections" id="create-powers">
              <EntryListEditor
                key={`statuses-${entryEditorReset}`}
                title="Statuses"
                description="Add conditions and temporary effects."
                entries={charInfo.statuses.map((status) => ({ ...status, description: '' }))}
                onAdd={addStatus}
                onRemove={removeStatus}
                disabled={saveloading || loading}
                descriptionRequired={false}
                tone="status"
              />
              <EntryListEditor
                key={`skills-${entryEditorReset}`}
                title="Passives"
                description="Add always-on talents and effects."
                entries={charInfo.skills}
                onAdd={addSkill}
                onRemove={removeSkill}
                disabled={saveloading || loading}
                tone="passive"
              />
            </div>

            <section className="spell-slots-section">
              <h3>Spell Slots</h3>
              <p>Set the available slots for every spell level. Leave non-caster levels at zero.</p>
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

            <section className="locations-section" id="create-locations">
            <h3>Locations</h3>
            <p className="section-description">Record homes, factions, destinations, and other places tied to this character.</p>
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
                    <td data-label="Name">{location.name}</td>
                    <td data-label="Relation">{location.relation}</td>
                    <td data-label="Background">{location.background}</td>
                    <td className="location-action-cell" data-label="Remove">
                      <button disabled={saveloading || loading} type="button" className="location-row-action remove-button" aria-label={`Remove ${location.name}`} onClick={() => removeLocation(location.clientId)}>
                        <BiX className='xicon'/>  
                      </button>
                    </td>
                    <td className="location-action-cell" data-label="Edit">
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

          <section className="inventory-section" id="create-inventory">
            <div className="inventory-heading">
              <div>
                <h3>Inventory</h3>
                <p>Add equipment one item at a time, then edit or remove saved entries below.</p>
              </div>
              <span>{charInfo.inventory.length} / {VALIDATION_LIMITS.items} items</span>
            </div>
            {inventoryError && <p className="error-message">{inventoryError}</p>}
            <div className="inventory-editor">
              <div className="inventory-identity-fields">
                <label>Item name
                  <input className="form-input" disabled={saveloading || loading} maxLength={VALIDATION_LIMITS.shortText} placeholder="e.g. Moon-touched sword" value={itemDraft.name} onChange={(event) => setItemDraft((item) => ({ ...item, name: event.target.value }))} />
                </label>
                <label>Item type
                  <span className="inventory-type-input">
                    <ItemTypeIcon type={itemDraft.item_type} className="item-type-icon" />
                    <select className="form-input" disabled={saveloading || loading} value={itemDraft.item_type} onChange={(event) => setItemDraft((item) => ({ ...item, item_type: event.target.value as InventoryItem['item_type'] }))}>{itemTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}</select>
                  </span>
                </label>
                <label>Quantity
                  <input className="form-input" disabled={saveloading || loading} type="number" min="1" max="99" value={itemDraft.quantity} onChange={(event) => updateItemNumber('quantity', event.target.value)} />
                </label>
                <label className="inventory-description-input">Item description
                  <textarea className="form-input" disabled={saveloading || loading} maxLength={VALIDATION_LIMITS.text} placeholder="Describe the item's appearance, purpose, or special properties…" value={itemDraft.description} onChange={(event) => setItemDraft((item) => ({ ...item, description: event.target.value }))} />
                </label>
              </div>

              <fieldset className="inventory-modifiers">
                <legend>Ability modifiers <span>Optional</span></legend>
                <div className="inventory-modifier-grid">
                  {(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((ability) => (
                    <label className="inventory-modifier-cell" key={ability}>
                      <span>{ability.toUpperCase()}</span>
                      <input aria-label={`${ability.toUpperCase()} item modifier`} className="form-input" disabled={saveloading || loading} type="number" min={-VALIDATION_LIMITS.modifier} max={VALIDATION_LIMITS.modifier} value={itemDraft[`${ability}_modifier`]} onChange={(event) => updateItemNumber(`${ability}_modifier`, event.target.value)} />
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className="inventory-effectiveness-input">Effectiveness
                <input className="form-input" disabled={saveloading || loading} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} value={effectivenessText} onChange={(event) => {
                  if (event.target.value === '' || /^\d+$/.test(event.target.value)) setEffectivenessText(event.target.value);
                }} />
              </label>

              <div className="inventory-editor-actions">
                <span className="inventory-editor-buttons">
                  <button className="button inventory-save-button" disabled={saveloading || loading || (!editingItemClientId && charInfo.inventory.length >= VALIDATION_LIMITS.items)} type="button" onClick={saveItemDraft}>{editingItemClientId ? 'Update Item' : 'Add Item'}</button>
                  {editingItemClientId && <button className="button inventory-cancel-button" disabled={saveloading || loading} type="button" onClick={cancelItemEdit}>Cancel</button>}
                </span>
              </div>
            </div>
            <div className="inventory-saved-heading"><h4>Saved equipment</h4><span>{charInfo.inventory.length} items</span></div>
            {charInfo.inventory.length === 0 ? <p className="inventory-empty">No inventory items yet. Add the first item above.</p> : (
              <div className="inventory-list" aria-label="Saved inventory items">
                {charInfo.inventory.map((item) => (
                  <article className="inventory-card" key={item.clientId}>
                    <div className="inventory-card-body">
                      <div className="inventory-card-heading">
                        <ItemTypeIcon type={item.item_type} className="item-type-icon inventory-card-icon" />
                        <h4>{item.name}</h4>
                        <p className="inventory-item-type"><span>{item.item_type}</span><strong>×{item.quantity}</strong></p>
                        <p className="inventory-item-description">{item.description || 'No description provided.'}</p>
                      </div>
                      <div className="inventory-card-details">
                        <dl className="inventory-card-modifiers">
                          {(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((ability) => (
                            <div className={item[`${ability}_modifier`] === 0 ? 'is-neutral' : ''} key={ability}>
                              <dt>{ability.toUpperCase()}</dt>
                              <dd>{item[`${ability}_modifier`] >= 0 ? '+' : ''}{item[`${ability}_modifier`]}</dd>
                            </div>
                          ))}
                        </dl>
                        <p className="inventory-effectiveness"><strong>Effectiveness</strong><span>{item.effectiveness}</span></p>
                      </div>
                    </div>
                    <div className="inventory-card-actions">
                      <button className="inventory-item-action edit-button" type="button" disabled={saveloading || loading} aria-label={`Edit ${item.name}`} onClick={() => editItem(item)}>Edit</button>
                      <button className="inventory-item-action remove-button" type="button" disabled={saveloading || loading} aria-label={`Remove ${item.name}`} onClick={() => removeItem(item.clientId)}><BiX className="xicon" aria-hidden="true" /> Remove</button>
                    </div>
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
