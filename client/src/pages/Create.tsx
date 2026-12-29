import SheetNavigation from '../components/SheetNavigation';
import { useSheetDraft } from '../hooks/useSheetDraft';
import { usePortrait } from '../hooks/usePortrait';
import { SpellBook } from '../components/CombatOptions';
import { recommendedSpellSlots } from '../components/spellSlots';
import { useSaveCharacter } from '../hooks/useSaveCharacter';
import { abilities } from '../components/player_info';
import './Create.css';
import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import CreationCollections from '../components/CreationCollections';
import ListAttr from '../components/list_attr.tsx';
import validChar from '../validation/validChar';
import LoadingModal from '../components/loading_modal.tsx';
import { runGenerationWorkflow, type InfoKind } from '../services/generate.ts';
import type { AbilityName, NpcAction, NpcField, PlayerAction, PlayerField } from '../components/player_info.ts';
import { classOptions, npcTypeOptions, spellLevels } from '../components/player_info.ts';
import PopupModal from '../components/popup_modal.tsx';
import EntryListEditor, { type NameDescriptionEntry } from '../components/EntryListEditor.tsx';
import { fetchPlayer } from '../hooks/usePlayers.ts';
import { fetchNpc } from '../hooks/useNpcs.ts';
import { copyInfoDraft, imageFileError, normalizeSkill, VALIDATION_LIMITS } from '../validation/character.ts';
import { abilityModifier, signed } from '../components/playTools.ts';
import { preparePlayerForSave, rollAbilities, rollCharacterHitPoints } from '../components/characterRolls.ts';

const creationSections = ['Basics', 'Story & traits', 'Skills & spells', 'Locations', 'Inventory'] as const;
type CreatePageProps = { kind: InfoKind };
const abilityFields: { key: AbilityName; label: string }[] = [
  { key: 'str', label: 'Strength' },
  { key: 'dex', label: 'Dexterity' },
  { key: 'con', label: 'Constitution' },
  { key: 'int', label: 'Intelligence' },
  { key: 'wis', label: 'Wisdom' },
  { key: 'cha', label: 'Charisma' },
];

export function CreatePage({ kind }: CreatePageProps) {
  const { charInfo, dispatch, normalizeInfo, warning } = useSheetDraft(kind);
  const { portrait, previewImageUrl, imageFile, setImageFile } = usePortrait(charInfo.image_path);
  const [section, setSection] = useState<typeof creationSections[number]>('Basics');
  const isNpc = kind === 'npcs';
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

  const saveMutation = useSaveCharacter(kind);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [popup, setpopup] = useState(false);
  const [popupMessage, setpopupMessage] = useState('');
  const [lookupId, setLookupId] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [copying, setCopying] = useState<'location' | 'item' | null>(null);
  const [entryEditorReset, setEntryEditorReset] = useState(0);
  const [abilitiesRolled, setAbilitiesRolled] = useState(false);
  const rollFeedbackTimeout = useRef<number | null>(null);

  const saveloading = saveMutation.isPending;

  const rollAllAbilities = () => {
    const rolledAbilities = rollAbilities();
    abilityFields.forEach((ability) => dispatch({ type: 'SET_ABILITY', ability: ability.key, value: rolledAbilities[ability.key] }));
    const hitPoints = rollCharacterHitPoints(charInfo.classes, charInfo.level, rolledAbilities.con);
    if (charInfo.level === 0) dispatch({ type: 'SET_FIELD', field: 'level', value: hitPoints.level });
    if (isNpc || charInfo.id === '0') {
      dispatch({ type: 'SET_FIELD', field: 'max_hp', value: hitPoints.maxHp });
      dispatch({ type: 'SET_FIELD', field: 'current_hp', value: hitPoints.maxHp });
    }

    if (rollFeedbackTimeout.current !== null) window.clearTimeout(rollFeedbackTimeout.current);
    setAbilitiesRolled(true);
    rollFeedbackTimeout.current = window.setTimeout(() => {
      setAbilitiesRolled(false);
      rollFeedbackTimeout.current = null;
    }, 180);
  };

  const capacity = recommendedSpellSlots(charInfo);
  const setSpellSlots = (spellLevel: (typeof spellLevels)[number], value: number) => {
    dispatch({
      type: 'SET_SPELL_SLOT',
      level: spellLevel,
      value: Math.max(0, Math.min(capacity[spellLevel], Math.trunc(value))),
    });
  };

  useEffect(() => () => {
    if (rollFeedbackTimeout.current !== null) window.clearTimeout(rollFeedbackTimeout.current);
  }, []);

  const changeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, type } = e.target;
    let { value } = e.target;
    if (abilities.some(ability => ability === name)) {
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

  async function fileChangeHandler(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files ? e.target.files[0] : null;
    if (!file) return;
    const error = imageFileError(file);
    if (error) {
      failPop(error);
      e.target.value = '';
      return;
    }


    setImageFile(file);
  }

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
    saveMutation.reset();
    setSection('Basics');
    setLookupId('');
    setpopupMessage('');
    setEntryEditorReset((version) => version + 1);
    setAbilitiesRolled(false);
    setImageFile(null);
    dispatch({ type: 'RESET' });
  }

  const loadById = async () => {
    if (busy) return;
    const requestedId = lookupId.trim();
    if (!requestedId) {
      failPop(`Enter a ${isNpc ? 'NPC' : 'player'} ID to copy.`);
      return;
    }

    setpopup(false);
    setLookupLoading(true);
    try {
      const loadedInfo = isNpc ? await fetchNpc(requestedId) : await fetchPlayer(requestedId);
      saveMutation.reset();
      const copiedInfo = copyInfoDraft(loadedInfo, kind);
      dispatch({ type: 'REPLACE', info: copiedInfo } as PlayerAction | NpcAction);
      setLookupId('');
      setImageFile(null);
      setAbilitiesRolled(false);
      setEntryEditorReset(version => version + 1);
      successPop(`${isNpc ? 'NPC' : 'Player'} copied into a new draft. Saving will create a new record.`);
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      const serverMessage = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
        ? error.response.data.error
        : undefined;
      failPop(status === 404
        ? `No ${isNpc ? 'NPC' : 'player'} was found for that ID.`
        : serverMessage || `Unable to copy that ${isNpc ? 'NPC' : 'player'}. Please try again.`);
    } finally {
      setLookupLoading(false);
    }
  };

  async function handlegenerate() {
    setLoading(true);

    const validationResult = validChar(charInfo, isNpc ? charInfo.max_hp : null,
      charInfo.level || Math.max(1, charInfo.classes.length), charInfo.classes);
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

  async function save(){
    const validationResult = validChar(charInfo, isNpc ? charInfo.max_hp : null, charInfo.level, charInfo.classes);
    if (isNpc && charInfo.current_hp > charInfo.max_hp) {
      failPop('Failed to save character: Current HP cannot exceed Max HP.');
      return;
    }
    if (validationResult != "valid") {
      failPop(`Failed to save character: ${validationResult}. Please fix the errors and try again.`);
      return;
    }

    try {
      const info = isNpc ? charInfo : preparePlayerForSave(charInfo);
      // Keep the same HP roll when retrying an interrupted create.
      if (info !== charInfo) dispatch({ type: 'REPLACE', info } as PlayerAction);
      const savedInfo = await saveMutation.mutateAsync({ info, imageFile });

      dispatch({ type: 'REPLACE', info: savedInfo } as PlayerAction | NpcAction);
      setImageFile(null);
      successPop('Character saved successfully!');
    }
    catch (error) {
      const serverMessage = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
        ? error.response.data.error
        : error instanceof Error ? error.message : 'Please try again.';
      failPop(`Failed to save character: ${serverMessage}`);
    }
    return;
  }

  const needsCopy = (charInfo.id !== '0' && !charInfo.sheet_revision) ||
    (axios.isAxiosError(saveMutation.error) && [404, 409].includes(saveMutation.error.response?.status ?? 0));

  function keepAsCopy() {
    saveMutation.reset();
    dispatch({ type: 'REPLACE', info: copyInfoDraft(charInfo, kind) } as PlayerAction | NpcAction);
    setEntryEditorReset(version => version + 1);
  }

  const busy = saveloading || loading || lookupLoading || copying !== null;

  return (
    <>
      <section className="create-header">
        <h2>{isNpc ? 'NPC Creation' : 'Player Creation'}</h2>
        <p className="create-intro-copy">Drafts save in this browser. Generate fills in missing details.</p>
      </section>
      <section className="create-form">
        <div className="background-display">
          <div className="create-overview">
            <SheetNavigation label="Creation sections" sections={creationSections} active={section} select={setSection} />
          </div>

          {!isNpc && charInfo.id !== '0' && !charInfo.max_hp && <p role="status">Saving will roll starting HP for this player.</p>}
          {needsCopy && (
            <div role="alert">
              Check the roster for the latest version. You can keep these edits as a new draft.
              This clears equipment assignments and leaves the original unchanged.
              <button type="button" className="button" disabled={busy} onClick={keepAsCopy}>Keep as new draft</button>
            </div>
          )}
          {warning && <p role="alert">{warning}</p>}
          <form inert={busy} onSubmit={event => event.preventDefault()} className="form">
            <details className="create-id-lookup" hidden={section !== 'Basics'}>
              <summary>Copy a saved {isNpc ? 'NPC' : 'player'} by ID</summary>
              <div className="create-id-lookup-controls">
                <input
                  className="form-input"
                  id={`${kind}-lookup-id`}
                  aria-label={`${isNpc ? 'NPC' : 'Player'} ID`}
                  type="text"
                  value={lookupId}
                  onChange={(event) => setLookupId(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void loadById();
                    }
                  }}
                  placeholder={`Enter source ${isNpc ? 'NPC' : 'player'} ID`}
                  autoComplete="off"
                  disabled={lookupLoading || saveloading || loading}
                />
                <button className="button" type="button" onClick={() => void loadById()} disabled={lookupLoading || saveloading || loading}>
                  {lookupLoading ? 'Copying…' : 'Copy sheet'}
                </button>
              </div>
            </details>
            <div hidden={section !== 'Basics'} className="top-form-row" id="create-identity">
              <div className='character-form-grid'>
                <div className="character-form-heading">
                  <h3>Identity &amp; abilities</h3>
                  <button className={`ability-roll-button${abilitiesRolled ? ' is-rolled' : ''}`} aria-pressed={abilitiesRolled} disabled={saveloading || loading} type="button" onClick={rollAllAbilities}>Roll all abilities</button>
                </div>
                <label className="core-field" htmlFor="name"><span>Character name</span><input className='form-input' type="text" autoCorrect='off' maxLength={VALIDATION_LIMITS.shortText} id="name" name="name" value={charInfo.name} onChange={changeHandler}/></label>
                {isNpc && 'type' in charInfo && (
                    <label className="core-field" htmlFor="type"><span>NPC type</span><select className='form-input' name="type" id="type" value={charInfo.type} onChange={selectChangeHandler}>
                      {npcTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select></label>
                )}
                <label className="core-field" htmlFor="gender"><span>Gender</span><select className='form-input' name="gender" id="gender" value={charInfo.gender} onChange={selectChangeHandler}>
                  <option value="" defaultChecked>Randomize</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non-binary">Non-Binary</option>
                </select></label>
                <label className="core-field" htmlFor="alignment"><span>Alignment</span><select className='form-input' name="alignment" id="alignment" value={charInfo.alignment} onChange={selectChangeHandler}>
                  <option value="" defaultChecked>Randomize</option>
                  <option value="lawful good">Lawful Good</option>
                  <option value="neutral good">Neutral Good</option>
                  <option value="chaotic good">Chaotic Good</option>
                  <option value="lawful neutral">Lawful Neutral</option>
                  <option value="true neutral">True Neutral</option>
                  <option value="chaotic neutral">Chaotic Neutral</option>
                  <option value="lawful evil">Lawful Evil</option>
                  <option value="neutral evil">Neutral Evil</option>
                  <option value="chaotic evil">Chaotic Evil</option>
                </select></label>
                <label className="core-field" htmlFor="level"><span>Level</span><input className='form-input' type="number" min="0" max="20" step="1" id="level" name="level" value={charInfo.level} onChange={changeHandler}/></label>
                {isNpc && <>
                <label className="core-field" htmlFor="current_hp"><span>Current hit points</span><input className='form-input' type="number" min="0" max={charInfo.max_hp} step="1" id="current_hp" name="current_hp" value={charInfo.current_hp} onChange={changeHandler}/></label>
                <label className="core-field" htmlFor="max_hp"><span>Maximum hit points</span><input className='form-input' type="number" min="0" max={VALIDATION_LIMITS.hp} step="1" id="max_hp" name="max_hp" value={charInfo.max_hp} onChange={changeHandler}/></label>
                </>}
                {abilityFields.map(({ key, label }) => (
                    <label className="core-field ability-core-field" htmlFor={key} key={key}>
                      <span>{label}</span>
                      <span className="ability-input-row">
                      <input className='form-input' type="number" min="0" max="20" step="1" id={key} name={key} value={String(charInfo[key])} onChange={changeHandler}/>
                      <output htmlFor={key} aria-label={`${label} modifier`}>{signed(abilityModifier(charInfo[key]))}</output>
                      </span>
                    </label>
                ))}
              </div>

                <div className='create-appearance'>
                  <h3>Appearance</h3>
                  <div className="appearance-display">
                    {(previewImageUrl || portrait.data || charInfo.image_url) !== '' ? (
                      <img src={previewImageUrl || portrait.data || charInfo.image_url} alt="Character" className="create-character-image" />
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

            <div hidden={section !== 'Story & traits'} className="background-group" id="create-story">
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
            <div hidden={section !== 'Story & traits'} className="list-attr-group" aria-label="Character traits">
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

            <div className="creation-powers" hidden={section !== 'Skills & spells'}>
            <div className="name-description-sections" id="create-powers">
              <EntryListEditor
                key={`statuses-${entryEditorReset}`}
                title="Statuses"
                description=""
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
                description=""
                entries={charInfo.skills}
                onAdd={addSkill}
                onRemove={removeSkill}
                disabled={saveloading || loading}
                tone="passive"
              />
            </div>

            <SpellBook classes={charInfo.classes} available={Object.values(capacity).some(Boolean)} />

            <section className="spell-slots-section">
              <div className="spell-slot-heading">
                <h3>Spell Slots</h3>
                <p>Class and level set capacity. Adjust remaining slots below.</p>
              </div>
              <div className="spell-slot-grid">
                {spellLevels.map((spellLevel) => (
                  <div className="spell-slot-control" key={spellLevel}>
                    <label htmlFor={`spell-slot-${spellLevel}`}><span>Level {spellLevel}</span><small>Max {capacity[spellLevel]}</small></label>
                    <div>
                      <button type="button" aria-label={`Decrease level ${spellLevel} spell slots`} disabled={saveloading || loading || charInfo.spell_slots[spellLevel] === 0} onClick={() => setSpellSlots(spellLevel, charInfo.spell_slots[spellLevel] - 1)}>−</button>
                    <input
                      id={`spell-slot-${spellLevel}`}
                      className="form-input"
                      aria-label={`Level ${spellLevel} spell slots`}
                      type="number"
                      min="0"
                      max={capacity[spellLevel]}
                      value={charInfo.spell_slots[spellLevel]}
                      onChange={(event) => setSpellSlots(spellLevel, Number(event.target.value) || 0)}
                    />
                      <button type="button" aria-label={`Increase level ${spellLevel} spell slots`} disabled={saveloading || loading || charInfo.spell_slots[spellLevel] >= capacity[spellLevel]} onClick={() => setSpellSlots(spellLevel, charInfo.spell_slots[spellLevel] + 1)}>+</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            </div>
            <CreationCollections key={entryEditorReset} charInfo={charInfo} dispatch={dispatch} section={section}
              kind={kind} copying={copying} setCopying={setCopying} busy={busy} successPop={successPop} failPop={failPop}>
              {editing => <div className="create-form-actions">
                {editing && <span role="status">Update or cancel the {editing} edit before saving.</span>}
                <button disabled={busy || Boolean(editing) || (charInfo.id !== '0' && !charInfo.sheet_revision)} type="button" onClick={() => save()} className='button'>{saveloading ? "Saving..." : "Save"}</button>
                <button disabled={busy} type="button" onClick={() => handlegenerate()} className='button'>{loading ? "Generating..." : "Generate"}</button>
                <button disabled={busy} type='button' onClick={() => reset()} className='button'>Reset</button>
              </div>}
            </CreationCollections>
          </form>
        </div>
      </section>
      <LoadingModal isOpen={loading} description="Generating character..." />
      <LoadingModal isOpen={saveloading} description="Saving character..." />
      <LoadingModal isOpen={lookupLoading} description={`Copying ${isNpc ? 'NPC' : 'player'}...`} />
      <LoadingModal isOpen={copying === 'location'} description="Copying location..." />
      <LoadingModal isOpen={copying === 'item'} description="Copying item..." />
      <PopupModal isOpen={popup} isSuccess={success} message={popupMessage} onClose={() => setpopup(false)} />
    </>
  )
}

export default function Create() {
  return <CreatePage kind="players" />;
}
