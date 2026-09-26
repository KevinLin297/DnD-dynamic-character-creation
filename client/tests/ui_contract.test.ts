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

    expect(styles).toContain('--content-width: min(1280px, 100%)');
    expect(styles).toContain('.appearance-file-actions');
    expect(styles).toMatch(/\.appearance-file-actions\s*\{[^}]*width:\s*95%/s);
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
    for (const icon of ['GiDiceTwentyFacesTwenty', 'SiGooglehome', 'GiCharacter', 'FaUsers', 'FiLogOut']) {
      expect(app).toContain(`<${icon} className='icon' aria-hidden="true" focusable="false"/>`);
    }
    expect(styles).toMatch(/\.sidebar \.sidebar-title\s*\{[^}]*font-size:\s*0\.9rem/s);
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

  it('registers read-only play pages and links them from both lists', () => {
    const app = readClientFile('App.tsx');
    expect(app).toContain('/play-character/:infoId');
    expect(app).toContain('/play-npc/:infoId');
    expect(readPageFile('Char_list.tsx')).toContain('`/play-character/${character.id}`');
    expect(readPageFile('Npc_list.tsx')).toContain('`/play-npc/${npc.id}`');
    const play = readClientFile('components/PlayInfo.tsx');
    expect(play).toContain('role="progressbar"');
    expect(play).not.toContain('onChange=');
  });
});
