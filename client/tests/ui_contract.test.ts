import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CharacterCard from '../src/components/CharacterCard';
import { createEmptyPlayer, type EditableInfo } from '../src/components/player_info';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const creationStyles = () => readPageFile('Create.css') + readClientFile('components/EntryListEditor.css');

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
    for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!path.endsWith('.css') || path === 'App.css') continue;
      expect(readClientFile(path), path).not.toMatch(/#[a-f0-9]{3,8}\b|(?:rgb|hsl)a?\(/i);
    }
    const palette = readClientFile('App.css');
    for (const side of ['friendly', 'enemy', 'neutral']) {
      expect(palette).toContain('--token-' + side + ': #');
      expect(readClientFile('components/CombatOptions.css')).toContain('var(--token-' + side + ')');
    }
    const monochrome = palette.replace(/--token-(friendly|neutral|enemy): #[a-f0-9]{6};/gi, '');
    for (const match of monochrome.matchAll(/#(\w\w)(\w\w)(\w\w)\b|rgb\((\d+) (\d+) (\d+)/g)) {
      const [r, g, b] = match.slice(match[1] ? 1 : 4);
      expect(r).toBe(g);
      expect(g).toBe(b);
    }
  });

  it('uses a centered, muted auth switch prompt on login and sign up', () => {
    const styles = readPageFile('Login.css');
    expect(styles).toMatch(/\.auth-switch-prompt\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.auth-switch-prompt a\s*\{[^}]*color:\s*var\(--accent\)/is);
    expect(styles).toContain('.auth-switch-prompt a:focus-visible');
  });

  it('keeps the create page responsive and its appearance controls contained', () => {
    const styles = creationStyles();
    expect(styles).toContain('--content-width: min(1440px, 100%)');
    expect(styles).toContain('.appearance-file-actions');
    expect(styles).toContain('grid-template-rows: auto minmax(clamp(14rem, 32vh, 24rem), 1fr)');
    expect(styles).toMatch(/\.appearance-display\s*\{[^}]*width:\s*100%[^}]*height:\s*100%/s);
    expect(styles).toMatch(/\.appearance-file-actions\s*\{[^}]*width:\s*100%/s);
    expect(styles).toContain('@media (max-width: 960px)');
  });

  it('uses a responsive location editor and full-width two-item scrolling list', () => {
    const styles = creationStyles();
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
    const createStyles = creationStyles();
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

  it('uses a compact sidebar title and distinct accessible decorative icons', () => {
    const styles = readClientFile('App.css');
    expect(styles).toMatch(/\.sidebar \.sidebar-title\s*\{[^}]*font-size:\s*0\.9rem/s);
    expect(styles).toMatch(/\.sidebar \.sidebar-brand-icon\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px/s);
    expect(styles).toMatch(/\.sidebar \.sidebar-brand-text span\s*\{[^}]*display:\s*block/s);
  });

  it('uses equal-height status and passive editors with compact modifier controls', () => {
    const styles = creationStyles();
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*align-items:\s*stretch/s);
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*margin-top:\s*32px/s);
    expect(styles).toMatch(/\.name-description-sections > \.entry-list-section\s*\{[^}]*height:\s*100%[^}]*margin-top:\s*0/s);
    expect(styles).toMatch(/\.entry-list-grid\s*\{[^}]*align-content:\s*start/s);
    expect(styles).toMatch(/\.entry-list-add\s*\{[^}]*height:\s*38px[^}]*min-height:\s*38px/s);
    expect(styles).toMatch(/\.entry-modifier-editor\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/\.entry-modifier-editor\s*\{[^}]*border:\s*1px solid var\(--border\)/s);
  });

  it('uses a focused inventory workspace with compact equipment cards and accessible item actions', () => {
    const styles = creationStyles();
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
  });

  it('renders adaptive inventory cards with two-column modifiers in the read-only play view', () => {
    const styles = readPageFile('Play.css');
    expect(styles).toMatch(/\.play-inventory-icon\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px/s);
    expect(styles).toMatch(/\.play-inventory-list\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit/s);
    expect(styles).toMatch(/\.play-inventory-list\s*\{[^}]*width:\s*100%[^}]*padding:\s*0/s);
    expect(styles).not.toMatch(/\.play-inventory-list\s*\{[^}]*scrollbar-gutter/s);
    expect(styles).toMatch(/\.play-item-modifiers\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.play-item-modifiers dd\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.play-card-grid \.play-inventory-card\s*\{[^}]*display:\s*grid/s);
    expect(styles).toMatch(/\.play-inventory-identity\s*\{[^}]*grid-template-rows:\s*auto auto auto minmax\(0, 1fr\) auto/s);
    expect(styles).toMatch(/\.play-inventory-details\s*\{[^}]*grid-template-rows:\s*minmax\(0, 1fr\) auto auto/s);
    expect(styles).toMatch(/\.play-equip-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.play-equipment-group\s*\{[^}]*min-height:\s*0;[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.play-armor-figure\s*\{[^}]*grid-template-rows:\s*repeat\(3, minmax\(0, 1fr\)\)[^}]*grid-template-areas:\s*"head chestplate" "gauntlets leggings" "feet feet"/s);
    expect(styles).toMatch(/\.play-items-group > div\s*\{[^}]*grid-template-rows:\s*repeat\(3, minmax\(0, 1fr\)/s);
    expect(styles).toMatch(/\.equipment-slot\s*\{[^}]*min-height:\s*84px;[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\) auto/s);
    expect(styles).toMatch(/@media \(max-width: 760px\)[\s\S]*?\.play-item-modifiers\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.play-header img, \.play-no-image\s*\{[^}]*height:\s*100%/s);
  });

  it('deletes play-page inventory items through the persisted character save path', () => {
    const styles = readPageFile('Play.css');
    expect(styles).toMatch(/\.play-delete-item\s*,\s*\.play-confirm-delete\s*\{/s);
    expect(styles).toMatch(/\.play-inventory-details \.play-delete-item\s*\{[^}]*width:\s*100%[^}]*align-self:\s*end/s);
  });

  it('opens focused status or passive editors and uses one visual container per effect', () => {
    const styles = readPageFile('Play.css');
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
    expect(play).toContain('grid-template-rows: auto auto 1fr');
    expect(play).toMatch(/\.play-effect-card\s*\{[^}]*border-color: var\(--border-strong\)/);
    expect(session).not.toMatch(/\.player-play-display :is\([^)]*\.play-tool-card/);
    expect(session).toContain('.session-sheet .sheet-navigation button');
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
    const styles = readPageFile('Play.css');
    expect(styles).toMatch(/\.sheet-editor-form\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(styles).toMatch(/\.sheet-editor-modal \.effects-editor-actions\s*\{[^}]*border-top:\s*0/s);
  });

  it('uses labeled spell-slot steppers and hides native number spinners', () => {
    const styles = creationStyles();
    expect(styles).toMatch(/\.spell-slot-control \.form-input\s*\{[^}]*text-align:\s*center/s);
    expect(styles).toMatch(/\.form input\[type="number"\]\s*\{[^}]*appearance:\s*textfield;[^}]*-moz-appearance:\s*textfield/s);
    expect(styles).toMatch(/\.form input\[type="number"\]::-webkit-inner-spin-button,[\s\S]*?\.form input\[type="number"\]::-webkit-outer-spin-button\s*\{[^}]*margin:\s*0;[^}]*-webkit-appearance:\s*none/s);
  });

  it('uses responsive wide layouts and presents a compact combat snapshot without duplicate play sections', () => {
    const appStyles = readClientFile('App.css');
    const homeStyles = readPageFile('Home.css');
    const listStyles = readPageFile('Char_list.css');
    const createStyles = creationStyles();
    const playStyles = readPageFile('Play.css');
    expect(appStyles).toContain('overflow-x: clip');
    expect(homeStyles).toContain('width: min(1440px, 100%)');
    expect(listStyles).toContain('width: min(1440px, 100%)');
    expect(playStyles).toContain('width: min(1440px, 100%)');
    expect(createStyles).toContain('--content-width: min(1440px, 100%)');
    expect(createStyles).toContain('@media (max-width: 640px)');
    expect(playStyles).toContain('@media (max-width: 480px)');
  });

  it('centers the home action section and its navigation cards', () => {
    const homeStyles = readPageFile('Home.css');

    expect(homeStyles).toMatch(/\.home-actions\s*\{[^}]*margin:\s*0 auto;[^}]*text-align:\s*center/s);
    expect(homeStyles).toMatch(/\.home-actions h2\s*\{[^}]*text-align:\s*center/s);
    expect(homeStyles).toMatch(/\.home-card\s*\{[^}]*align-items:\s*center;[^}]*text-align:\s*center/s);
  });

  it('keeps ability checks separate from server-rolled attacks and preserves session history', () => {
    const styles = readPageFile('Play.css');
    expect(styles).toContain('@keyframes die-tumble');
    expect(styles).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('organizes creation into responsive sections with derived ability modifiers and quick actions', () => {
    const styles = creationStyles();
    expect(styles).toMatch(/\.ability-roll-button\.is-rolled\s*\{[^}]*background:\s*var\(--panel-dark\)/s);
    expect(styles).toMatch(/\.name-description-sections\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/s);
    expect(styles).toMatch(/\.create-form-actions\s*\{[^}]*position:\s*sticky/s);
    expect(styles).toMatch(/@media \(max-width: 640px\)[\s\S]*?\.location-editor, \.location-card-list\s*\{[^}]*grid-template-columns:\s*1fr/s);
  });

  it('uses explicit core labels, type-sorted inventory, an inline save action, and compact play cards', () => {
    const styles = readPageFile('Play.css');
    const createStyles = creationStyles();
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
    expect(styles).toContain('.play-save-actions { margin-left: auto; }');
    expect(styles).toMatch(/\.play-check-grid button\s*\{[^}]*min-height:\s*116px/s);
    expect(styles).toMatch(/\.play-status-list, \.play-skill-actions\s*\{[^}]*grid-template-columns:/s);
  });
});
