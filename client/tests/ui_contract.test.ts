import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CharacterCard from '../src/components/CharacterCard';
import { createEmptyPlayer, createEmptyNpc, type EditableInfo } from '../src/components/player_info';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readPageFile = (fileName: string) => readFileSync(
  new URL(`../src/pages/${fileName}`, import.meta.url),
  'utf8',
);

const readClientFile = (relativePath: string) => readFileSync(
  new URL(`../src/${relativePath}`, import.meta.url),
  'utf8',
);

function renderCard(character: EditableInfo) {
  const noop = () => {};
  return renderToStaticMarkup(createElement(CharacterCard, {
    character, busy: true, onPlay: noop, onEdit: noop, onRemove: noop,
  }));
}

describe('page UI contracts', () => {
  it('limits color to the shared token disposition variables', () => {
    const root = new URL('../src/', import.meta.url);
    for (const path of readdirSync(root, { recursive: true })) {
      if (!path.endsWith('.css') || path === 'App.css') continue;
      expect(readClientFile(path), path).not.toMatch(/#[a-f0-9]{3,8}\b|(?:rgb|hsl)a?\(/i);
    }
    const palette = readClientFile('App.css');
    for (const side of ['friendly', 'enemy', 'neutral']) {
      expect(palette).toContain('--token-' + side + ': #');
      expect(readPageFile('Session.css')).toContain('var(--token-' + side + ')');
    }
    const monochrome = palette.replace(/--token-(friendly|neutral|enemy): #[a-f0-9]{6};/gi, '');
    for (const match of monochrome.matchAll(/#(\w\w)(\w\w)(\w\w)\b|rgb\((\d+) (\d+) (\d+)/g)) {
      const [r, g, b] = match.slice(match[1] ? 1 : 4);
      expect(r).toBe(g);
      expect(g).toBe(b);
    }
  });

  it('uses a centered, muted auth switch prompt on login and sign up', () => {
    const login = readPageFile('Login.tsx');
    const signUp = readPageFile('Sign_In.tsx');
    const styles = readPageFile('Login.css');

    expect(login).toContain('className="auth-switch-prompt"');
    expect(signUp).toContain('className="auth-switch-prompt"');
    expect(styles).toMatch(/\.auth-switch-prompt\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.auth-switch-prompt a\s*\{[^}]*color:\s*var\(--accent\)/is);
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

  it('uses a responsive location editor and full-width two-item scrolling list', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');
    const locationNameEditor = /<input name="locationName"[\s\S]*?value=\{locationName\}[\s\S]*?onKeyDown=\{handleEnterKey\}/;

    expect(create).toMatch(locationNameEditor);
    expect(create).toContain('className="location-add-button"');
    expect(create).toContain('className="location-card-list"');
    expect(create).toContain('className="location-card"');
    expect(create).toContain('className="location-row-action remove-button"');
    expect(create).toContain('className="location-row-action edit-button"');
    expect(styles).toMatch(/\.location-editor\s*\{[^}]*grid-template-columns:/s);
    expect(styles).toMatch(/\.location-card-list\s*\{[^}]*max-height:\s*310px[^}]*grid-template-columns:\s*minmax\(0, 1fr\)[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.location-add-button\s*\{[^}]*min-height:\s*48px/s);
    expect(styles).toMatch(/\.locations-section \.location-row-action\s*\{[^}]*height:\s*36px/s);
  });

  it('isolates character list portraits and gives both actions matching dimensions', () => {
    const characterList = renderCard({ ...createEmptyPlayer(), image_url: '/portrait.png' });
    const styles = readPageFile('Char_list.css');

    expect(characterList).toContain('class="character-card-image"');
    expect(characterList).toContain('character-action-button character-edit-button');
    expect(characterList).toContain('character-action-button character-remove-button');
    expect(styles).toMatch(/\.character-image-box\s*\{[^}]*width:\s*248px[^}]*height:\s*248px/s);
    expect(styles).toMatch(/\.character-action-button\s*\{[^}]*width:\s*112px[^}]*height:\s*42px/s);
    expect(styles).toContain('object-fit: cover');
  });

  it('places Level below the character name and renders all six ability scores directly', () => {
    const characterList = renderCard({ ...createEmptyPlayer(), str: 11, dex: 12, con: 13, int: 14, wis: 15, cha: 16 });
    const styles = readPageFile('Char_list.css');
    const levelPosition = characterList.indexOf('<strong>Level:');
    const racePosition = characterList.indexOf('<strong>Race:');

    expect(levelPosition).toBeGreaterThan(characterList.indexOf('<h3>'));
    expect(levelPosition).toBeLessThan(racePosition);
    expect(characterList).toContain('class="character-abilities"');
    ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].forEach((ability, index) => {
      expect(characterList).toContain(`<dt>${ability}</dt><dd>${11 + index}</dd>`);
    });
    expect(styles).toContain('.ability-score-grid');
    expect(styles).toMatch(/\.character-abilities\s*\{[^}]*height:\s*248px/s);
    expect(styles).toMatch(/\.ability-score-grid\s*\{[^}]*grid-template-rows:\s*repeat\(3, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/@media \(max-width: 900px\)[\s\S]*?\.character-abilities\s*\{[^}]*height:\s*auto/s);
    expect(styles).toContain('@media (max-width: 900px)');
  });

  it('uses unified dark fields, aligned list cards, and a compact location editor', () => {
    const appStyles = readClientFile('App.css');
    const createStyles = readPageFile('Create.css');
    const listStyles = readClientFile('components/list_attr.css');

    expect(appStyles).toContain('--field-bg: #090909');
    expect(appStyles).toContain("font: 16px/1.5 'Segoe UI'");
    expect(createStyles).toMatch(/\.form \.form-select,[\s\S]*?\.form \.form-input\s*\{[^}]*height:\s*40px[^}]*background:\s*var\(--field-bg\)/s);
    expect(createStyles).toMatch(/\.list-attr-group\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/s);
    expect(listStyles).toMatch(/\.list-attr\s*\{[^}]*width:\s*100%[^}]*min-height:\s*292px/s);
    expect(createStyles).toMatch(/\.location-editor textarea\s*\{[^}]*min-height:\s*76px/s);
    expect(createStyles).toMatch(/\.location-editor\s*\{[^}]*background:\s*var\(--field-bg\)/s);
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

    expect(create).toContain('const saveloading = saveMutation.isPending;');
    expect(create).toContain('<LoadingModal isOpen={saveloading} description="Saving character..." />');
    expect(create).toContain('disabled={saveloading || loading} type="button" onClick={() => save()}');
    expect(create).toContain('disabled={saveloading || loading} type="button" onClick={() => handlegenerate()}');
    expect(create).toContain("disabled={saveloading || loading} type='reset'");
    expect(create).toContain('disabled={saveloading || loading} type="button" className="location-row-action remove-button"');
    expect(create).toContain('disabled={saveloading || loading} type="button" className="location-row-action edit-button"');
    expect(create).toMatch(/const validationResult = validChar[\s\S]*?if \(validationResult != "valid"\)[\s\S]*?return;[\s\S]*?saveMutation\.mutateAsync/);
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
    const generation = readClientFile('services/generate.ts');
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
    expect(npcList).toContain('<CharacterCard');
    expect(playerList).toContain('<CharacterCard');
    expect(renderCard(createEmptyNpc())).toContain('<strong>Type:</strong> ' + createEmptyNpc().type);
    expect(renderCard(createEmptyPlayer())).not.toContain('<strong>Type:');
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

  it('supports cloning saved sheets without retaining persisted IDs', () => {
    const playerList = readPageFile('Char_list.tsx');
    const create = readPageFile('Create.tsx');
    const createStyles = readPageFile('Create.css');

    expect(playerList).toContain('navigator.clipboard.writeText(String(characterId))');
    expect(playerList).toContain('aria-label={`Copy ${character.name || "character"} ID`}');
    expect(playerList).toContain('className="character-copy-status" role="status"');
    expect(create).toContain('const loadedInfo = isNpc ? await fetchNpc(requestedId) : await fetchPlayer(requestedId);');
    expect(create).toContain('const copiedInfo = copyInfoDraft(loadedInfo, kind);');
    expect(create).toContain("dispatch({ type: 'REPLACE', info: copiedInfo }");
    expect(create).toContain("setLookupId('')");
    expect(create).not.toContain('setLookupId(savedInfo.id)');
    expect(create).toContain("Copy by {isNpc ? 'NPC' : 'player'} ID");
    expect(create).toContain('<LoadingModal isOpen={lookupLoading}');
    expect(create).toContain('Saving will create a new record.');
    expect(create).toContain("? `No ${isNpc ? 'NPC' : 'player'} was found for that ID.`");
    expect(createStyles).toMatch(/\.create-id-lookup\s*\{[^}]*grid-template-columns:/s);
  });

  it('copies owned item and location IDs into new add-form drafts', () => {
    const create = readPageFile('Create.tsx');
    const copyHooks = readClientFile('hooks/useCopyResources.ts');

    expect(create).toContain('Copy location by ID');
    expect(create).toContain('Copy item by ID');
    expect(create).toContain("copyRecordId(`${kind}:${location.id}`, 'Location')");
    expect(create).toContain("copyRecordId(String(item.id), 'Item')");
    expect(create).toContain("setLocationId('')");
    expect(create).toContain("normalizeItem({ ...item, id: '', clientId: '' })");
    expect(copyHooks).toContain('/api/copy/items/${itemId}');
    expect(copyHooks).toContain('/api/copy/locations/${ownerKind}/${locationId}');
  });

  it('uses equal-height status and passive editors with compact modifier controls', () => {
    const editor = readClientFile('components/EntryListEditor.tsx');
    const styles = readPageFile('Create.css');

    expect(editor).toContain('className="entry-primary-fields"');
    expect(editor).toContain('className="entry-editor-footer"');
    expect(editor).toContain('>Add</button>');
    expect(editor).not.toContain('>Add {tone');
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*align-items:\s*stretch/s);
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*margin-top:\s*32px/s);
    expect(styles).toMatch(/\.name-description-sections > \.entry-list-section\s*\{[^}]*height:\s*100%[^}]*margin-top:\s*0/s);
    expect(styles).toMatch(/\.entry-list-grid\s*\{[^}]*align-content:\s*start/s);
    expect(styles).toMatch(/\.entry-list-add\s*\{[^}]*height:\s*38px[^}]*min-height:\s*38px/s);
    expect(styles).toMatch(/\.entry-modifier-editor\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/\.entry-modifier-editor\s*\{[^}]*border:\s*1px solid var\(--border\)/s);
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
    for (const label of ['Type:', 'Gender:', 'Alignment:', 'Hit Points', 'Ability Scores', 'Classes', 'Races', 'Titles', 'Physical Description', 'Background', 'Locations', 'Inventory']) {
      expect(play).toContain(label);
    }
    expect(play).toContain('className="play-level">Level {info.level}</p>');
    expect(play).not.toContain('className="play-level"><strong>');
    expect(readClientFile('components/PlayActions.tsx')).toContain('<h4>Statuses</h4>');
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
    expect(create.indexOf('aria-label="Item name"')).toBeLessThan(create.indexOf('aria-label="Item type"'));
    expect(create.indexOf('aria-label="Item type"')).toBeLessThan(create.indexOf('className="form-input inventory-description-input"'));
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
    expect(play).toContain('abilities.map(');
    expect(readClientFile('components/player_info.ts')).toContain("export const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;");
    expect(styles).toMatch(/\.play-inventory-icon\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px/s);
    expect(styles).toMatch(/\.play-inventory-list\s*\{[^}]*grid-template-columns:\s*repeat\(3/s);
    expect(styles).toMatch(/\.play-inventory-list\s*\{[^}]*width:\s*100%[^}]*padding:\s*0/s);
    expect(styles).not.toMatch(/\.play-inventory-list\s*\{[^}]*scrollbar-gutter/s);
    expect(styles).toMatch(/\.play-item-modifiers\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.play-item-modifiers dd\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.play-card-grid \.play-inventory-card\s*\{[^}]*display:\s*grid/s);
    expect(play).toMatch(/className="play-inventory-identity"[\s\S]*?className="play-inventory-actions"[\s\S]*?className="play-inventory-details"/);
    expect(styles).toMatch(/\.play-inventory-identity\s*\{[^}]*grid-template-rows:\s*auto auto auto minmax\(0, 1fr\) auto/s);
    expect(styles).toMatch(/\.play-inventory-details\s*\{[^}]*grid-template-rows:\s*minmax\(0, 1fr\) auto auto/s);
    expect(styles).toMatch(/\.play-equip-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.play-equipment-group\s*\{[^}]*min-height:\s*424px;[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.play-armor-figure\s*\{[^}]*grid-template-rows:\s*repeat\(3, minmax\(0, 1fr\)\)[^}]*grid-template-areas:\s*"head chestplate" "gauntlets leggings" "feet feet"/s);
    expect(styles).toMatch(/\.play-items-group > div\s*\{[^}]*grid-template-rows:\s*repeat\(3, minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.equipment-slot\s*\{[^}]*min-height:\s*112px;[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\) 34px/s);
    expect(styles).toMatch(/@media \(max-width: 760px\)[\s\S]*?\.play-item-modifiers\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.play-header img, \.play-no-image\s*\{[^}]*height:\s*100%/s);
  });

  it('deletes play-page inventory items through the persisted character save path', () => {
    const play = readClientFile('components/PlayInfo.tsx');
    const styles = readPageFile('Play.css');

    expect(play).toContain('title="Delete inventory item?"');
    expect(play).toContain("inventory: info.inventory.filter((item) => item.clientId !== itemToDelete.clientId)");
    expect(play).toContain('itemId === deletedItemId ? null : itemId');
    expect(play).toContain('const saveMutation = useSaveCharacter(kind)');
    expect(play).toContain('await saveMutation.mutateAsync({ info: updatedInfo })');
    expect(play).toContain("aria-label={`Delete ${item.name || 'inventory item'}`}");
    expect(play).toContain("savePending ? 'Deleting…' : 'Delete item'");
    expect(styles).toMatch(/\.play-delete-item\s*,\s*\.play-confirm-delete\s*\{/s);
    expect(styles).toMatch(/\.play-inventory-details \.play-delete-item\s*\{[^}]*width:\s*100%[^}]*align-self:\s*end/s);
  });

  it('opens focused status or passive editors and uses one visual container per effect', () => {
    const actions = readClientFile('components/PlayActions.tsx');
    const editor = readClientFile('components/EffectsEditorModal.tsx');
    const styles = readPageFile('Play.css');

    expect(actions).toContain("setEffectsEditor('statuses')");
    expect(actions).toContain("setEffectsEditor('passives')");
    expect(actions).toContain('section={effectsEditor}');
    expect(editor).toContain("section: 'statuses' | 'passives'");
    expect(editor).toContain("section === 'statuses' ? <EntryListEditor");
    expect(styles).toMatch(/\.play-status-list, \.play-skill-actions\s*\{[^}]*overflow-y:\s*auto[^}]*\}/s);
    expect(styles).toMatch(/\.play-status-list article, \.play-skill-actions article\s*\{[^}]*text-align:\s*left/s);
    expect(styles).toMatch(/\.play-spell-actions article\s*\{[^}]*justify-items:\s*center[^}]*text-align:\s*center/s);
    expect(styles).not.toMatch(/\.play-status-list, \.play-skill-actions\s*\{[^}]*scrollbar-gutter/s);
    expect(styles).not.toMatch(/\.play-spell-actions > div\s*\{[^}]*scrollbar-gutter/s);
    expect(styles).not.toMatch(/\.play-status-list, \.play-skill-actions\s*\{[^}]*border:/s);
  });

  it('keeps session effects distinct, portrait aligned and drawer headings centered', () => {
    const session = readPageFile('Session.css');
    const play = readPageFile('Play.css');
    const actions = readClientFile('components/PlayActions.tsx');
    expect(actions).toContain('<span>{info.statuses.length}</span>');
    expect(actions).toContain('<span>{info.skills.length}</span>');
    expect(play).toContain('grid-template-rows: auto auto 1fr');
    expect(play).toMatch(/\.play-effect-card\s*\{[^}]*border-color: var\(--border-strong\)/);
    expect(session).not.toMatch(/\.player-play-display :is\([^)]*\.play-tool-card/);
    expect(session).toMatch(/\.player-play-display \.play-header\s*\{[^}]*align-items: stretch/);
    expect(session).toContain('grid-template-columns: 44px minmax(0, 1fr) 44px');
    expect(session).toContain('.session-lobby h1, .session-status h1 { text-align: center; }');
  });

  it('shows full-width locations with two cards visible before scrolling in play', () => {
    const styles = readPageFile('Play.css');

    expect(styles).toMatch(/\.play-location-list\s*\{[^}]*max-height:\s*min\(310px, 70vh\)[^}]*grid-template-columns:\s*minmax\(0, 1fr\)[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.play-location-list\s*\{[^}]*width:\s*100%[^}]*padding:\s*0/s);
    expect(styles).not.toMatch(/\.play-location-list\s*\{[^}]*scrollbar-gutter/s);
  });

  it('uses a single-record in-place editor for new or existing items and locations', () => {
    const editor = readClientFile('components/SheetSectionEditorModal.tsx');
    const styles = readPageFile('Play.css');

    expect(editor).toContain('<option value="new">New item</option>');
    expect(editor).toContain('<option value="new">New location</option>');
    expect(editor).toContain('className="sheet-editor-form"');
    expect(editor).toMatch(/const inventory = selectedRecordId === 'new'\s*\? \[\.\.\.info\.inventory, item\]/);
    expect(editor).toMatch(/const locations = selectedRecordId === 'new'\s*\? \[\.\.\.info\.locations, location\]/);
    expect(editor).toContain('info.inventory.map((entry) => entry.clientId === selectedRecordId ? item : entry)');
    expect(editor).toContain('info.locations.map((entry) => entry.clientId === selectedRecordId ? location : entry)');
    expect(editor).not.toContain('draft.inventory.map');
    expect(editor).not.toContain('draft.locations.map');
    expect(editor).toContain('<span>Quantity</span>');
    expect(editor).toContain('<span>Effectiveness</span>');
    expect(editor).toContain("effectiveness: event.target.value === '' ? 0 : Number(event.target.value)");
    expect(styles).toMatch(/\.sheet-editor-form\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.sheet-editor-modal \.effects-editor-actions\s*\{[^}]*border-top:\s*0/s);
  });

  it('uses labeled spell-slot steppers and hides native number spinners', () => {
    const create = readPageFile('Create.tsx');
    const styles = readPageFile('Create.css');

    expect(create).toMatch(/className="spell-slot-grid"[\s\S]*?type="number"/);
    expect(create).toContain('aria-label={`Decrease level ${spellLevel} spell slots`}');
    expect(create).toContain('aria-label={`Increase level ${spellLevel} spell slots`}');
    expect(create).toContain('setSpellSlots(spellLevel, charInfo.spell_slots[spellLevel] + 1)');
    expect(styles).toMatch(/\.spell-slot-control \.form-input\s*\{[^}]*text-align:\s*center/s);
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

    for (const label of ['Take damage', 'Heal', 'Deal Damage', 'Roll damage', 'Statuses', 'Passives', 'Spell Slot Controls', 'Ability Checks', 'Dice Tray', 'Session Log']) {
      expect(actions).toContain(label);
    }
    expect(actions).not.toContain('Roll initiative');
    expect(actions).not.toContain("'Ready'");
    expect(actions).toContain('const controlsDisabled = pending || rollModalOpen');
    expect(actions).toContain('Some targets could not be loaded. Self actions are still available.');
    expect(hooks).toContain('api.post(`/api/${kind}/${infoId}/actions`, action)');
  });

  it('shows every roll in a modal and animated dice tray with restorable session history', () => {
    const actions = readClientFile('components/PlayActions.tsx');
    const styles = readPageFile('Play.css');

    expect(actions).toContain('variant="roll"');
    expect(actions).toContain('className="play-die-stage"');
    expect(actions).toContain('id="dice-ability"');
    expect(actions).toContain('<option value="none">No modifier</option>');
    expect(actions).toContain('diceModifier');
    expect(actions).toContain('abilityContribution(info, ability).total');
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
    expect(create).toContain("aria-pressed={abilitiesRolled}");
    expect(create).toContain("abilitiesRolled ? ' is-rolled' : ''");
    expect(create).toContain('rollCharacterHitPoints(charInfo.classes, charInfo.level, rolledAbilities.con)');
    expect(create).toContain('window.setTimeout(() =>');
    expect(styles).toMatch(/\.ability-roll-button\.is-rolled\s*\{[^}]*background:\s*var\(--panel-dark\)/s);
    expect(create).toContain('signed(abilityModifier(charInfo[key]))');
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/\.create-form-actions\s*\{[^}]*position:\s*sticky/s);
    expect(styles).toMatch(/@media \(max-width: 640px\)[\s\S]*?\.location-editor, \.location-card-list\s*\{[^}]*grid-template-columns:\s*1fr/s);
  });

  it('uses explicit core labels, type-sorted inventory, a fixed save action, and compact play cards', () => {
    const create = readPageFile('Create.tsx');
    const entryEditor = readClientFile('components/EntryListEditor.tsx');
    const play = readClientFile('components/PlayInfo.tsx');
    const actions = readClientFile('components/PlayActions.tsx');
    const styles = readPageFile('Play.css');
    const createStyles = readPageFile('Create.css');

    expect(create).toContain('<label className="core-field" htmlFor="name"><span>Character name</span>');
    expect(create).toContain('<label className="core-field" htmlFor="current_hp"><span>Current hit points</span>');
    expect(create).toContain('className="core-field ability-core-field"');
    expect(create).toContain('placeholder="Location name"');
    expect(create).not.toContain('className="location-card-marker"');
    expect(create).toContain('className="location-card-relation"');
    expect(create).toContain('className="location-card-background"');
    expect(create).toContain('className="location-background-field"');
    expect(createStyles).toMatch(/\.location-background-field > span\s*\{[^}]*place-items:\s*center/s);
    expect(createStyles).toMatch(/\.inventory-heading > span\s*\{[^}]*border:\s*0[^}]*border-radius:\s*0/s);
    expect(createStyles).toMatch(/\.entry-list-editor\s*\{[^}]*background:\s*var\(--field-bg\)/s);
    expect(createStyles).not.toMatch(/\.entry-list-editor\s*\{[^}]*linear-gradient/s);
    expect(createStyles).toMatch(/\.entry-list-grid\s*\{[^}]*width:\s*100%[^}]*padding:\s*0/s);
    expect(createStyles).not.toMatch(/\.entry-list-grid\s*\{[^}]*scrollbar-gutter/s);
    expect(createStyles).not.toMatch(/\.location-card-list\s*\{[^}]*scrollbar-gutter/s);
    expect(createStyles).toMatch(/\.inventory-list\s*\{[^}]*width:\s*100%[^}]*padding:\s*0/s);
    expect(createStyles).not.toMatch(/\.inventory-list\s*\{[^}]*scrollbar-gutter/s);
    expect(readClientFile('components/list_attr.css')).toMatch(/\.list-items\s*\{[^}]*height:\s*142px[^}]*flex:\s*0 0 142px[^}]*overflow-y:\s*hidden/s);
    expect(readClientFile('components/list_attr.css')).toMatch(/\.list-items\.is-scrollable\s*\{[^}]*overflow-y:\s*auto/s);
    expect(readClientFile('components/list_attr.css')).toMatch(/\.list-row\s*\{[^}]*height:\s*42px[^}]*flex:\s*0 0 42px/s);
    expect(readClientFile('components/list_attr.css')).toMatch(/\.list-attr\s*\{[^}]*min-height:\s*292px/s);
    expect(readClientFile('components/list_attr.tsx')).toContain('visibleValues.length > 3 ? " is-scrollable" : ""');
    expect(entryEditor).toContain('placeholder={`Enter ${title.slice(0, -1).toLowerCase()} name`}');
    expect(entryEditor).toContain('placeholder="Describe when this passive applies"');
    expect(create).toContain('const sortedInventory = sortInventoryByType(charInfo.inventory)');
    expect(play).toContain('const sortedInventory = sortInventoryByType(info.inventory)');
    expect(play).toContain("healthState !== 'healthy'");
    expect(play).not.toContain('Equipment and its effects on core abilities.');
    expect(actions).not.toContain('Temporary effects');
    expect(actions).not.toContain('Always active');
    expect(styles).toMatch(/\.play-save-actions\s*\{[^}]*position:\s*fixed;[^}]*top:\s*18px;[^}]*right:\s*24px/s);
    expect(styles).toMatch(/\.play-check-grid button\s*\{[^}]*min-height:\s*116px/s);
    expect(styles).toMatch(/\.play-status-list, \.play-skill-actions\s*\{[^}]*grid-template-columns:/s);
  });
});
