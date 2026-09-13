import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGetMock } = vi.hoisted(() => ({
  apiGetMock: vi.fn(),
}));

vi.mock('../api', () => ({
  default: {
    get: apiGetMock,
  },
}));

import { fetchCharacterLocations } from '../src/hooks/useCharacters';

describe('fetchCharacterLocations', () => {
  beforeEach(() => {
    apiGetMock.mockReset();
  });

  it('reads persisted locations from the character locations response', async () => {
    apiGetMock.mockResolvedValue({
      data: {
        locations: [
          {
            id: 'location-1',
            name: 'Waterdeep',
            relation: 'Home',
            background: 'A harbor city.',
          },
        ],
      },
    });

    const locations = await fetchCharacterLocations('character-1');

    expect(apiGetMock).toHaveBeenCalledWith('/api/characters/character-1/locations');
    expect(locations).toHaveLength(1);
    expect(locations[0]).toMatchObject({
      id: 'location-1',
      name: 'Waterdeep',
      relation: 'Home',
      background: 'A harbor city.',
    });
    expect(locations[0].clientId).toEqual(expect.any(String));
    expect(locations[0].clientId).not.toBe('');
  });
});
