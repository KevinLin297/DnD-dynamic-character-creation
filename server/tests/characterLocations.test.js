import { beforeEach, describe, expect, it, vi } from 'vitest';

const { supabaseMock } = vi.hoisted(() => ({
  supabaseMock: {
    from: vi.fn(),
  },
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => supabaseMock),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn(function GoogleGenAI() {}),
}));

import { get_char_locations } from '../controllers.js';

function createCharacterQuery(character) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: character, error: null }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

function createLocationQuery(result) {
  const query = {
    select: vi.fn(),
    eq: vi.fn().mockResolvedValue(result),
  };
  query.select.mockReturnValue(query);
  return query;
}

function createResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

describe('get_char_locations', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('returns an authorized character location list scoped only by character id', async () => {
    const locations = [{ id: 'location-1', char_id: 'char-1', name: 'Waterdeep' }];
    const characterQuery = createCharacterQuery({ id: 'char-1', user_id: 'user-1' });
    const locationQuery = createLocationQuery({ data: locations, error: null });
    supabaseMock.from.mockImplementation((table) => (
      table === 'characters' ? characterQuery : locationQuery
    ));
    const res = createResponse();

    await get_char_locations(
      { params: { charId: 'char-1' }, body: {}, user: { id: 'user-1' } },
      res,
    );

    expect(locationQuery.eq).toHaveBeenCalledOnce();
    expect(locationQuery.eq).toHaveBeenCalledWith('char_id', 'char-1');
    expect(res.json).toHaveBeenCalledWith({ locations });
  });

  it('rejects unauthorized access without querying or exposing locations', async () => {
    const characterQuery = createCharacterQuery(null);
    supabaseMock.from.mockReturnValue(characterQuery);
    const res = createResponse();

    await get_char_locations(
      { params: { charId: 'char-1' }, body: {}, user: { id: 'user-2' } },
      res,
    );

    expect(supabaseMock.from).toHaveBeenCalledTimes(1);
    expect(supabaseMock.from).toHaveBeenCalledWith('characters');
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'User does not have access to this character' });
  });

  it('returns 500 when the authorized location query fails', async () => {
    const characterQuery = createCharacterQuery({ id: 'char-1', user_id: 'user-1' });
    const locationError = new Error('locations unavailable');
    const locationQuery = createLocationQuery({ data: null, error: locationError });
    supabaseMock.from.mockImplementation((table) => (
      table === 'characters' ? characterQuery : locationQuery
    ));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = createResponse();

    await get_char_locations(
      { params: { charId: 'char-1' }, body: {}, user: { id: 'user-1' } },
      res,
    );

    expect(consoleSpy).toHaveBeenCalledWith('Supabase select error for locations:', locationError);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Failed to fetch character locations' });
    consoleSpy.mockRestore();
  });
});
