import { describe, expect, it } from 'vitest';
import { parseGeminiJson } from '../services/aiResponse.js';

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
