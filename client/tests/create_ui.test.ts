import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const createCss = readFileSync(new URL('../src/pages/Create.css', import.meta.url), 'utf8');
const createPage = readFileSync(new URL('../src/pages/Create.tsx', import.meta.url), 'utf8');

describe('Create page field styling', () => {
  it('applies one visual treatment to each editable field variant', () => {
    expect(createCss).toMatch(
      /\.form-select,\s*\.form-input,\s*\.appearance-input,\s*\.background-input,\s*\.location-field\s*{[^}]*box-sizing: border-box;[^}]*padding: 6px 8px;[^}]*font-family: inherit;[^}]*font-size: medium;[^}]*line-height: 1\.4;[^}]*color: var\(--text\);[^}]*background: var\(--surface\);[^}]*border: 1px solid var\(--border\);[^}]*border-radius: 6px;/s,
    );
  });

  it('keeps all three location fields at one fixed four-line footprint', () => {
    expect(createCss).toMatch(
      /\.location-field\s*{[^}]*width: 100%;[^}]*height: calc\(5\.6em \+ 14px\);[^}]*min-height: calc\(5\.6em \+ 14px\);[^}]*max-height: calc\(5\.6em \+ 14px\);/s,
    );
    expect(createCss).toMatch(
      /\.location-input-row textarea\.location-field\s*{[^}]*resize: none;[^}]*overflow-y: auto;/s,
    );
    expect(createPage.match(/className="location-field"/g)).toHaveLength(3);
    expect(createPage.match(/rows=\{4\}/g)).toHaveLength(2);
  });

  it('allocates equal table widths to the three location data columns', () => {
    expect(createCss).toMatch(
      /\.locations-table th:nth-child\(-n \+ 3\),\s*\.locations-table td:nth-child\(-n \+ 3\)\s*{[^}]*width: 28%;/s,
    );
  });
});
