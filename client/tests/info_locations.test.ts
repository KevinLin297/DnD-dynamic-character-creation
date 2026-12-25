import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGetMock } = vi.hoisted(() => ({ apiGetMock: vi.fn() }));
vi.mock('../src/api', () => ({ default: { get: apiGetMock } }));

import { fetchNpcLocations } from '../src/hooks/useNpcs';
import { fetchPlayerLocations } from '../src/hooks/usePlayers';

describe('location API separation', () => {
  beforeEach(() => apiGetMock.mockReset());

  it.each([
    ['player', fetchPlayerLocations, '/api/players/player-1/locations'],
    ['NPC', fetchNpcLocations, '/api/npcs/player-1/locations'],
  ])('reads %s locations from its own endpoint', async (_label, fetchLocations, endpoint) => {
    apiGetMock.mockResolvedValue({ data: { locations: [{ id: 'location-1', name: 'Waterdeep', relation: 'Home', background: 'A harbor city.' }] } });
    const locations = await fetchLocations('player-1');
    expect(apiGetMock).toHaveBeenCalledWith(endpoint);
    expect(locations[0].clientId).toEqual(expect.any(String));
  });
});
