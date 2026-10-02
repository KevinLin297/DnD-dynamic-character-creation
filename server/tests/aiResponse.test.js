import { describe, expect, it } from 'vitest';
import { parseGeminiJson, validateGeneratedBackground, validateGeneratedStats } from '../services/aiResponse.js';

describe('parseGeminiJson', () => {
  it('parses a plain Gemini JSON response', () => {
    expect(parseGeminiJson('{"str": 14, "dex": 12}')).toEqual({ str: 14, dex: 12 });
  });

  it('parses JSON wrapped in a json markdown fence', () => {
    expect(parseGeminiJson('```json\n{"name":"Arannis"}\n```')).toEqual({ name: 'Arannis' });
  });

  it('parses JSON wrapped in a generic markdown fence', () => {
    expect(parseGeminiJson('```\n{"classes":["Wizard"]}\n```')).toEqual({ classes: ['Wizard'] });
  });

  it('preserves nested character and location data', () => {
    const response = JSON.stringify({
      name: 'Arannis',
      str: 14,
      dex: 12,
      locations: [{ name: 'Waterdeep', relation: 'home', background: 'A harbor city.' }],
    });

    expect(parseGeminiJson(response)).toEqual(JSON.parse(response));
  });

  it('rejects an empty response', () => {
    expect(() => parseGeminiJson('  ')).toThrow('empty response');
  });

  it('rejects malformed JSON', () => {
    expect(() => parseGeminiJson('{"name":}')).toThrow();
  });

  it('rejects arrays and null because character responses must be objects', () => {
    expect(() => parseGeminiJson('[]')).toThrow('JSON object');
    expect(() => parseGeminiJson('null')).toThrow('JSON object');
  });
});

const generatedBackground = {
  name: 'Arannis',
  physical_description: 'Tall and travel-worn.',
  background: 'A former archivist.',
  locations: [{ name: 'Waterdeep', relation: 'Home', background: 'A harbor city.' }],
  races: ['Elf'],
  alignment: 'Neutral good',
  titles: ['Archivist'],
  classes: ['Wizard'],
  gender: 'non-binary',
};

describe('generated response validation', () => {
  it('accepts complete bounded backgrounds and preserves supplied character fields', () => {
    expect(validateGeneratedBackground(generatedBackground, 'players', { name: 'Keep Me' })).toEqual({
      ...generatedBackground,
      name: 'Keep Me',
    });
    expect(validateGeneratedBackground({ ...generatedBackground, type: 'Non-Player Ally' }, 'npcs', { type: 'Non-Player Enemy' }).type)
      .toBe('Non-Player Enemy');
  });

  it('rejects incomplete, oversized, extra, and invalid NPC background output', () => {
    expect(() => validateGeneratedBackground({ ...generatedBackground, background: '' }, 'players')).toThrow('invalid response');
    expect(() => validateGeneratedBackground({ ...generatedBackground, extra: true }, 'players')).toThrow('invalid response');
    expect(() => validateGeneratedBackground({ ...generatedBackground, type: 'Dragon' }, 'npcs')).toThrow('invalid response');
  });

  it('requires generated stats to preserve scores and allocate the exact requested points', () => {
    const requested = { stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, ASbonuses: 2 };
    expect(validateGeneratedStats({ ...requested.stats, str: 11, int: 11 }, requested)).toEqual({ ...requested.stats, str: 11, int: 11 });
    expect(() => validateGeneratedStats({ ...requested.stats, str: 12, int: 11 }, requested)).toThrow('invalid response');
    expect(() => validateGeneratedStats({ ...requested.stats, str: 9, int: 13 }, requested)).toThrow('invalid response');
  });
});
