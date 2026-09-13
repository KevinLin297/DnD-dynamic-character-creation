import { readFileSync } from 'node:fs';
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

  it('renders matching multiline location editors and a two-column Add action', () => {
    const create = readPageFile('Create.tsx');
    const locationNameEditor = /<textarea\s+name="locationName"[\s\S]*?value=\{locationName\}[\s\S]*?onKeyDown=\{handleEnterKey\}/;

    expect(create).toMatch(locationNameEditor);
    expect(create).toContain('<td colSpan={2} className="location-add-cell">');
    expect(create).toContain('className="location-add-button"');
    expect(readPageFile('Create.css')).toMatch(/\.location-add-button\s*\{[^}]*height:\s*50px/s);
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
    expect(styles).toContain('@media (max-width: 900px)');
  });

  it('uses unified dark fields, aligned list cards, and taller location editors', () => {
    const appStyles = readClientFile('App.css');
    const createStyles = readPageFile('Create.css');
    const listStyles = readClientFile('components/list_attr.css');

    expect(appStyles).toContain('--field-bg: #0d0f12');
    expect(appStyles).toContain("font: 18px/145% 'Trebuchet MS'");
    expect(createStyles).toMatch(/\.form \.form-select,[\s\S]*?\.form \.form-input\s*\{[^}]*height:\s*40px[^}]*background:\s*var\(--field-bg\)/s);
    expect(createStyles).toMatch(/\.list-attr-group\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/s);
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
    expect(home).toContain('username');
    expect(home).toContain('<LoadingModal isOpen={loading}');
  });

  it('registers discoverable Map, Dialogue, and Combat template routes', () => {
    const app = readClientFile('App.tsx');
    const template = readClientFile('components/feature_template.tsx');

    for (const [path, component] of [['map', 'Map'], ['dialogue', 'Dialogue'], ['combat', 'Combat']]) {
      expect(app).toContain(`<NavLink to="/${path}"`);
      expect(app).toContain(`<Route path="/${path}" element={<${component} />} />`);
      expect(readPageFile(`${component}.tsx`)).toContain('<FeatureTemplate');
    }
    expect(template).toContain('className="feature-template-workspace"');
    expect(template).not.toContain('<button');
    expect(readClientFile('App.css')).toContain('overflow-y: auto');
  });
});
