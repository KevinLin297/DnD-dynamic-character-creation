import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readPageFile = (fileName: string) => readFileSync(
  new URL(`../src/pages/${fileName}`, import.meta.url),
  'utf8',
);

const readClientFile = (relativePath: string) => readFileSync(
  new URL(`../src/${relativePath}`, import.meta.url),
  'utf8',
);

describe('page UI contracts', () => {
  it('uses a centered, muted auth switch prompt on login and sign up', () => {
    const login = readPageFile('Login.tsx');
    const signUp = readPageFile('Sign_In.tsx');
    const styles = readPageFile('Login.css');

    expect(login).toContain('className="auth-switch-prompt"');
    expect(signUp).toContain('className="auth-switch-prompt"');
    expect(styles).toMatch(/\.auth-switch-prompt\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.auth-switch-prompt a\s*\{[^}]*color:\s*#[0-9a-f]{6}/is);
    expect(styles).toContain('.auth-switch-prompt a:focus-visible');
  });

  it('keeps the create page responsive and its appearance controls contained', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');

    expect(styles).toContain('--content-width: min(1440px, 100%)');
    expect(styles).toContain('.appearance-file-actions');
    expect(styles).toMatch(/\.create-appearance\s*\{[^}]*grid-template-rows:\s*auto minmax\(420px, 1fr\)/s);
    expect(styles).toMatch(/\.appearance-display\s*\{[^}]*width:\s*100%[^}]*height:\s*100%/s);
    expect(styles).toMatch(/\.appearance-file-actions\s*\{[^}]*width:\s*100%/s);
    expect(create).toContain('className="appearance-file-actions"');
    expect(create).toContain("className='button appearance-remove-button'");
    expect(styles).toContain('@media (max-width: 960px)');
  });

  it('gives location inputs wider columns and all row actions matching hit areas', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');
    const locationNameEditor = /<textarea\s+name="locationName"[\s\S]*?value=\{locationName\}[\s\S]*?onKeyDown=\{handleEnterKey\}/;

    expect(create).toMatch(locationNameEditor);
    expect(create).toContain('<td colSpan={2} className="location-add-cell">');
    expect(create).toContain('className="location-add-button"');
    expect(create.match(/className="location-content-column"/g)).toHaveLength(3);
    expect(create.match(/className="location-action-column"/g)).toHaveLength(2);
    expect(create).toContain('className="location-row-action remove-button"');
    expect(create).toContain('className="location-row-action edit-button"');
    expect(styles).toMatch(/\.location-content-column\s*\{[^}]*width:\s*27\.333%/s);
    expect(styles).toMatch(/\.location-action-column\s*\{[^}]*width:\s*9%/s);
    expect(styles).toMatch(/\.location-add-button\s*\{[^}]*height:\s*50px/s);
    expect(styles).toMatch(/\.location-row-action\s*\{[^}]*width:\s*100%[^}]*height:\s*44px/s);
  });

  it('isolates character list portraits and gives both actions matching dimensions', () => {
    const characterList = readPageFile('Char_list.tsx');
    const styles = readPageFile('Char_list.css');

    expect(characterList).toContain('className="character-card-image"');
    expect(characterList).toContain('character-action-button character-edit-button');
    expect(characterList).toContain('character-action-button character-remove-button');
    expect(styles).toMatch(/\.character-image-box\s*\{[^}]*width:\s*248px[^}]*height:\s*248px/s);
    expect(styles).toMatch(/\.character-action-button\s*\{[^}]*width:\s*112px[^}]*height:\s*42px/s);
    expect(styles).toContain('object-fit: cover');
  });

  it('places Level below the character name and renders all six ability scores directly', () => {
    const characterList = readPageFile('Char_list.tsx');
    const styles = readPageFile('Char_list.css');
    const levelPosition = characterList.indexOf('<strong>Level:');
    const racePosition = characterList.indexOf('<strong>Race:');

    expect(levelPosition).toBeGreaterThan(characterList.indexOf('<h3>'));
    expect(levelPosition).toBeLessThan(racePosition);
    expect(characterList).toContain('className="character-abilities"');
    for (const ability of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
      expect(characterList).toContain(`<dd>{character.${ability}}</dd>`);
    }
    expect(styles).toContain('.ability-score-grid');
    expect(styles).toMatch(/\.character-abilities\s*\{[^}]*height:\s*248px/s);
    expect(styles).toMatch(/\.ability-score-grid\s*\{[^}]*grid-template-rows:\s*repeat\(3, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/@media \(max-width: 900px\)[\s\S]*?\.character-abilities\s*\{[^}]*height:\s*auto/s);
    expect(styles).toContain('@media (max-width: 900px)');
  });

  it('uses unified dark fields, aligned list cards, and taller location editors', () => {
    const appStyles = readClientFile('App.css');
    const createStyles = readPageFile('Create.css');
    const listStyles = readClientFile('components/list_attr.css');

    expect(appStyles).toContain('--field-bg: #0d0f12');
    expect(appStyles).toContain("font: 18px/145% 'Trebuchet MS'");
    expect(createStyles).toMatch(/\.form \.form-select,[\s\S]*?\.form \.form-input\s*\{[^}]*height:\s*40px[^}]*background:\s*var\(--field-bg\)/s);
    expect(createStyles).toMatch(/\.list-attr-group\s*\{[^}]*grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/s);
    expect(listStyles).toMatch(/\.list-attr\s*\{[^}]*width:\s*100%[^}]*min-height:\s*190px/s);
    expect(createStyles).toMatch(/\.location-input-row textarea\s*\{[^}]*min-height:\s*100px/s);
    expect(createStyles).toMatch(/\.locations-table\s*\{[^}]*border-top:\s*0/s);
  });

  it('uses the darker authentication panel and input surfaces', () => {
    const authStyles = readPageFile('Login.css');

    expect(authStyles).toMatch(/\.login-container\s*\{[^}]*background:\s*var\(--panel-dark\)/s);
    expect(authStyles).toMatch(/\.login-container input\s*\{[^}]*background:\s*var\(--field-bg\)/s);
  });

  it('provides home navigation without removing profile loading feedback', () => {
    const home = readPageFile('Home.tsx');

    expect(home).toContain("import './Home.css'");
    expect(home).toContain('to="/create"');
    expect(home).toContain('to="/char_list"');
    expect(home).toContain('to="/create-npc"');
    expect(home).toContain('to="/npc_list"');
    expect(home).toContain('username');
    expect(home).toContain('<LoadingModal isOpen={loading}');
  });

  it('removes campaign placeholder routes and registers separate player and NPC lists', () => {
    const app = readClientFile('App.tsx');

    for (const removedPath of ['/map', '/dialogue', '/combat']) {
      expect(app).not.toContain(removedPath);
    }
    for (const removedFile of [
      'pages/Map.tsx',
      'pages/Dialogue.tsx',
      'pages/Combat.tsx',
      'components/feature_template.tsx',
      'components/feature_template.css',
    ]) {
      expect(existsSync(new URL(`../src/${removedFile}`, import.meta.url))).toBe(false);
    }
    expect(app).toContain('<NavLink to="/char_list"');
    expect(app).toContain('<NavLink to="/npc_list"');
    expect(app).toContain('<Route path="/char_list" element={<Char_list />} />');
    expect(app).toContain('<Route path="/npc_list" element={<Npc_list />} />');
    expect(readClientFile('App.css')).toContain('overflow-y: auto');
  });

  it('uses a compact sidebar title and distinct accessible decorative icons', () => {
    const app = readClientFile('App.tsx');
    const styles = readClientFile('App.css');

    expect(app).toContain("className='tabdisplay sidebar-title'");
    expect(app).toContain("<GiDiceTwentyFacesTwenty className='icon sidebar-brand-icon' aria-hidden=\"true\" focusable=\"false\"/>");
    for (const icon of ['SiGooglehome', 'GiCharacter', 'FaUsers', 'FiLogOut']) {
      expect(app).toContain(`<${icon} className='icon' aria-hidden="true" focusable="false"/>`);
    }
    expect(app).toContain("<span className='linktext sidebar-brand-text'><span>DND Character</span><span>Creator</span></span>");
    expect(styles).toMatch(/\.sidebar \.sidebar-title\s*\{[^}]*font-size:\s*0\.9rem/s);
    expect(styles).toMatch(/\.sidebar \.sidebar-brand-icon\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px/s);
    expect(styles).toMatch(/\.sidebar \.sidebar-brand-text span\s*\{[^}]*display:\s*block/s);
  });

  it('drives save progress and action disabling from the live mutation state', () => {
    const create = readPageFile('Create.tsx');

    expect(create).toContain('const saveloading = savePlayerMutation.isPending || saveNpcMutation.isPending;');
    expect(create).toContain('<LoadingModal isOpen={saveloading} description="Saving character..." />');
    expect(create).toContain('disabled={saveloading || loading} type="button" onClick={() => save()}');
    expect(create).toContain('disabled={saveloading || loading} type="button" onClick={() => handlegenerate()}');
    expect(create).toContain("disabled={saveloading || loading} type='reset'");
    expect(create).toContain('disabled={saveloading || loading} type="button" className="location-row-action remove-button"');
    expect(create).toContain('disabled={saveloading || loading} type="button" className="location-row-action edit-button"');
    expect(create).toMatch(/const validationResult = validChar[\s\S]*?if \(validationResult != "valid"\)[\s\S]*?return;[\s\S]*?saveNpcMutation\.mutateAsync/);
  });

  it('keeps player and NPC creation separate', () => {
    const app = readClientFile('App.tsx');
    const create = readPageFile('Create.tsx');
    const createNpc = readPageFile('CreateNpc.tsx');

    expect(app).toContain('<Route path="/create" element={<Create />} />');
    expect(app).toContain('<Route path="/create-npc" element={<CreateNpc />} />');
    expect(createNpc).toContain('<CreatePage kind="npcs" />');
    expect(create).toContain('const storageKey = isNpc ? \'npcDraft\' : \'playerDraft\';');
    expect(create).toContain("{isNpc && 'type' in charInfo && (");
  });

  it('shows the sanitized failure popup for 503 errors before replacing the draft', () => {
    const create = readPageFile('Create.tsx');
    const generation = readClientFile('hooks/generate.tsx');
    expect(create).toContain('runGenerationWorkflow({');
    expect(create).toContain('onFailure: failPop');
    expect(create).toContain("dispatch({ type: 'REPLACE'");
    expect(generation).toContain('AI generation is temporarily unavailable. Please try again later.');
  });

  it('keeps player and NPC list editing separate and displays NPC type', () => {
    const playerList = readPageFile('Char_list.tsx');
    const npcList = readPageFile('Npc_list.tsx');

    expect(playerList).toContain('<h2>Player List</h2>');
    expect(playerList).toContain('usePlayersQuery()');
    expect(playerList).not.toContain('useNpcsQuery');
    expect(npcList).toContain('<h2>NPC List</h2>');
    expect(npcList).toContain('useNpcsQuery()');
    expect(npcList).toContain('<strong>Type:</strong> {npc.type}');
    expect(npcList).toContain('localStorage.setItem("npcDraft"');
    expect(npcList).toContain('navigate("/create-npc")');
  });

  it('navigates to Create only after the complete entity fetch succeeds', () => {
    const characterList = readPageFile('Char_list.tsx');
    const editHandler = characterList.slice(
      characterList.indexOf('const handleEditCharacter'),
      characterList.indexOf('const handleRemoveCharacter'),
    );

    expect(editHandler).toContain('editMutation.mutate(character, {');
    expect(editHandler).toMatch(/onSuccess:[\s\S]*?localStorage\.setItem[\s\S]*?navigate\("\/create"\)/);
    expect(editHandler.indexOf('navigate("/create")')).toBeGreaterThan(editHandler.indexOf('onSuccess:'));
  });

  it('registers interactive play pages and links them from both lists', () => {
    const app = readClientFile('App.tsx');
    const playCharacter = readPageFile('PlayCharacter.tsx');
    const playNpc = readPageFile('PlayNpc.tsx');
    expect(app).toContain('<Route path="/play-character" element={<PlayCharacter />} />');
    expect(app).toContain('/play-character/:infoId');
    expect(app).toContain('<Route path="/play-npc" element={<PlayNpc />} />');
    expect(app).toContain('/play-npc/:infoId');
    expect(readPageFile('Char_list.tsx')).toContain('`/play-character/${character.id}`');
    expect(readPageFile('Npc_list.tsx')).toContain('`/play-npc/${npc.id}`');
    expect(playCharacter).toContain('if (!infoId)');
    expect(playCharacter).toContain('to="/char_list"');
    expect(playCharacter).toContain('to="/create"');
    expect(playCharacter.indexOf('if (!infoId)')).toBeLessThan(playCharacter.indexOf('<SelectedCharacter infoId={infoId} />'));
    expect(playNpc).toContain('if (!infoId)');
    expect(playNpc).toContain('to="/npc_list"');
    expect(playNpc).toContain('to="/create-npc"');
    const play = readClientFile('components/PlayInfo.tsx');
    expect(play).toContain('role="progressbar"');
    expect(play).not.toContain('onChange=');
    for (const label of ['Type:', 'Level:', 'Gender:', 'Alignment:', 'Hit Points', 'Ability Scores', 'Classes', 'Races', 'Titles', 'Statuses', 'Physical Description', 'Background', 'Locations', 'Inventory']) {
      expect(play).toContain(label);
    }
    expect(play).not.toContain('<h3>Spell Slots</h3>');
    expect(play).not.toContain('<h3>Skills &amp; Passives</h3>');
    expect(play).toContain("location.name || 'Unnamed location'");
    expect(play).toContain("item.name || 'Unnamed item'");
  });

  it('uses a focused inventory workspace with compact equipment cards and accessible item actions', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');

    expect(create).toContain('className="inventory-modifier-grid"');
    expect(create.match(/className="inventory-modifier-cell"/g)).toHaveLength(1);
    expect(create).toContain('<ItemTypeIcon type={item.item_type} className="item-type-icon inventory-card-icon" />');
    expect(create).toContain('aria-label={`Edit ${item.name}`}');
    expect(create).toContain('aria-label={`Remove ${item.name}`}');
    expect(create).toContain('onClick={() => removeItem(item.clientId)}');
    expect(create).not.toContain('className="inventory-editor-heading"');
    expect(create).toContain('className="inventory-saved-heading"');
    expect(create).not.toContain("'Add equipment'");
    expect(create).not.toContain('Use modifiers only');
    expect(create).not.toContain('New equipment');
    expect(create).not.toContain('Add an inventory item');
    expect(create.indexOf('<label>Item name')).toBeLessThan(create.indexOf('<label>Item type'));
    expect(create.indexOf('<label>Item type')).toBeLessThan(create.indexOf('className="inventory-description-input"'));
    expect(create).toContain('value={itemDraft.description}');
    expect(create.indexOf('<ItemTypeIcon type={item.item_type}')).toBeLessThan(create.indexOf('<h4>{item.name}</h4>'));
    expect(create.indexOf('<h4>{item.name}</h4>')).toBeLessThan(create.indexOf('className="inventory-item-type"'));
    expect(styles).toMatch(/\/\* Inventory workspace \*\/[\s\S]*?\.inventory-editor\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) minmax\(220px, 300px\)/s);
    expect(styles).toMatch(/\/\* Inventory workspace \*\/[\s\S]*?\.inventory-modifier-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.form \.inventory-modifier-cell \.form-input\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\/\* Inventory workspace \*\/[\s\S]*?\.inventory-list\s*\{[^}]*grid-template-columns:\s*repeat\(3/s);
    expect(styles).toMatch(/\/\* Inventory workspace \*\/[\s\S]*?\.inventory-card-modifiers\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.inventory-card-modifiers dd\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.inventory-type-input\s*\{[^}]*grid-template-columns:\s*40px minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.item-type-icon\s*\{[^}]*width:\s*40px;[^}]*height:\s*40px/s);
    expect(styles).toMatch(/@media \(max-width: 960px\)[\s\S]*?\.inventory-editor\s*\{[^}]*grid-template-columns:\s*1fr/s);
    expect(styles).toMatch(/@media \(max-width: 640px\)[\s\S]*?\.inventory-heading\s*\{[^}]*flex-direction:\s*column/s);
    expect(create).toContain("const [effectivenessText, setEffectivenessText] = useState('0')");
    expect(create).toContain('value={effectivenessText}');
    expect(create).toContain("event.target.value === '' || /^\\d+$/.test(event.target.value)");
    expect(create).toContain('parseEffectivenessInput(effectivenessText)');
    expect(create).toMatch(/const cancelItemEdit[\s\S]*?setEffectivenessText\('0'\)/);
  });

  it('renders three-column inventory cards with two-column modifiers in the read-only play view', () => {
    const play = readClientFile('components/PlayInfo.tsx');
    const styles = readPageFile('Play.css');

    expect(play).toContain('<ItemTypeIcon type={item.item_type} className="play-inventory-icon" />');
    expect(play).toContain('className="play-item-modifiers"');
    expect(play).toContain("item.description || 'No description provided.'");
    expect(play.indexOf('<ItemTypeIcon type={item.item_type}')).toBeLessThan(play.indexOf("<h4>{item.name || 'Unnamed item'}</h4>"));
    expect(play.indexOf("<h4>{item.name || 'Unnamed item'}</h4>")).toBeLessThan(play.indexOf('className="play-item-type"'));
    expect(play).toContain("const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;");
    expect(styles).toMatch(/\.play-inventory-icon\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px/s);
    expect(styles).toMatch(/\.play-inventory-list\s*\{[^}]*grid-template-columns:\s*repeat\(3/s);
    expect(styles).toMatch(/\.play-item-modifiers\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.play-item-modifiers dd\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.play-card-grid \.play-inventory-card\s*\{[^}]*display:\s*grid/s);
    expect(styles).toMatch(/@media \(max-width: 760px\)[\s\S]*?\.play-item-modifiers\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.play-header img, \.play-no-image\s*\{[^}]*height:\s*100%/s);
  });

  it('centers spell-slot values and hides native number spinners without changing numeric inputs', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');

    expect(create).toMatch(/className="spell-slot-grid"[\s\S]*?type="number"/);
    expect(styles).toMatch(/\.spell-slot-grid \.form-input\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.form input\[type="number"\]\s*\{[^}]*appearance:\s*textfield;[^}]*-moz-appearance:\s*textfield/s);
    expect(styles).toMatch(/\.form input\[type="number"\]::-webkit-inner-spin-button,[\s\S]*?\.form input\[type="number"\]::-webkit-outer-spin-button\s*\{[^}]*margin:\s*0;[^}]*-webkit-appearance:\s*none/s);
  });

  it('uses responsive wide layouts and presents a compact combat snapshot without duplicate play sections', () => {
    const appStyles = readClientFile('App.css');
    const homeStyles = readPageFile('Home.css');
    const listStyles = readPageFile('Char_list.css');
    const create = readPageFile('Create.tsx');
    const createStyles = readPageFile('Create.css');
    const play = readClientFile('components/PlayInfo.tsx');
    const playStyles = readPageFile('Play.css');

    expect(appStyles).toContain('overflow-x: clip');
    expect(homeStyles).toContain('width: min(1440px, 100%)');
    expect(listStyles).toContain('width: min(1440px, 100%)');
    expect(playStyles).toContain('width: min(1440px, 100%)');
    expect(createStyles).toContain('--content-width: min(1440px, 100%)');
    expect(play).toContain('className="play-identity-panel"');
    expect(play).toContain('className="play-core-row"');
    expect(play).toContain('className="play-portrait-description"');
    expect(play).toContain('getHealthState(currentHp, maxHp)');
    expect(play).toContain("takingDamage ? ' is-taking-damage' : ''");
    expect(play).not.toContain('Combat vitality');
    expect(play.indexOf('className="play-portrait-description"')).toBeGreaterThan(play.indexOf('className="play-metadata"'));
    expect(play).toContain('Math.max(0, Math.min(info.current_hp, maxHp))');
    expect(play).not.toContain('<h3>Skills &amp; Passives</h3>');
    expect(play).not.toContain('<h3>Spell Slots</h3>');
    expect(create).toContain('title="Passives"');
    expect(create).toContain('title="Statuses"');
    expect(create).not.toContain('notSaved');
    expect(create).not.toContain('setPassives');
    expect(create).toContain('setEntryEditorReset((version) => version + 1)');
    expect(create).not.toContain('passives: charInfo');
    expect(createStyles).toContain('@media (max-width: 640px)');
    expect(playStyles).toContain('@media (max-width: 480px)');
  });

  it('centers the home action section and its navigation cards', () => {
    const homeStyles = readPageFile('Home.css');

    expect(homeStyles).toMatch(/\.home-actions\s*\{[^}]*margin:\s*0 auto;[^}]*text-align:\s*center/s);
    expect(homeStyles).toMatch(/\.home-actions h2\s*\{[^}]*text-align:\s*center/s);
    expect(homeStyles).toMatch(/\.home-card\s*\{[^}]*align-items:\s*center;[^}]*text-align:\s*center/s);
  });

  it('provides persistent campaign actions and session-only rolls on the play dashboard', () => {
    const actions = readClientFile('components/PlayActions.tsx');
    const hooks = readClientFile('hooks/usePlayActions.ts');

    for (const label of ['Take damage', 'Heal', 'Deal Damage', 'Roll damage', 'Statuses', 'Passives', 'Spell Slot Controls', 'Ability Checks', 'Roll initiative', 'Dice Tray', 'Session Log']) {
      expect(actions).toContain(label);
    }
    expect(actions).toContain('const controlsDisabled = pending || rollModalOpen');
    expect(actions).toContain('Some targets could not be loaded. Self actions are still available.');
    expect(hooks).toContain('api.post(`/api/${kind}/${infoId}/actions`, action)');
  });

  it('shows every roll in a modal and animated dice tray with restorable session history', () => {
    const actions = readClientFile('components/PlayActions.tsx');
    const styles = readPageFile('Play.css');

    expect(actions).toContain('variant="roll"');
    expect(actions).toContain('className="play-die-stage"');
    expect(actions).toContain("rollResult?.sides === sides ? 'is-rolling' : ''");
    expect(actions).toContain('setRollModalOpen(true)');
    expect(actions).toContain('disabled={controlsDisabled}');
    expect(actions).toContain('onClick={() => reroll(false)}>Reroll</button>');
    expect(actions).toContain('onClick={() => reroll(true)}>Reroll and add</button>');
    expect(actions).toContain('title={rollResult ? `d${rollResult.sides} rolled ${rollResult.die}`');
    expect(actions).toContain('rollResult.label !== `d${rollResult.sides}`');
    expect(actions).toContain('className="popup-modal__total"');
    expect(actions).toContain('setClearedLog(log)');
    expect(actions).toContain('onClick={restoreLog}>Restore');
    expect(styles).toContain('@keyframes die-tumble');
    expect(styles).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('organizes creation into responsive sections with derived ability modifiers and quick actions', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');

    expect(create).toContain('className="create-overview"');
    expect(create).toContain('href="#create-inventory"');
    expect(create).toContain('onClick={rollAllAbilities}>Roll all abilities');
    expect(create).toContain('signed(abilityModifier(charInfo[key]))');
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/\.create-form-actions\s*\{[^}]*position:\s*sticky/s);
    expect(styles).toMatch(/@media \(max-width: 640px\)[\s\S]*?\.locations-table tbody > tr:not\(:first-child\)/s);
  });
});
