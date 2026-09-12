import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readPageFile = (fileName: string) => readFileSync(
  new URL(`../src/pages/${fileName}`, import.meta.url),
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

  it('provides home navigation without removing profile loading feedback', () => {
    const home = readPageFile('Home.tsx');

    expect(home).toContain("import './Home.css'");
    expect(home).toContain('to="/create"');
    expect(home).toContain('to="/char_list"');
    expect(home).toContain('username');
    expect(home).toContain('<LoadingModal isOpen={loading}');
  });
});
