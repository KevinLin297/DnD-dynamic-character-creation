import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';

const { apiPostMock } = vi.hoisted(() => ({ apiPostMock: vi.fn() }));
vi.mock('../api', () => ({ default: { post: apiPostMock } }));

import {
  GENERATION_UNAVAILABLE_MESSAGE,
  runGenerationWorkflow,
} from '../src/hooks/generate';

const unavailable = { response: { status: 503, data: { error: 'provider detail must stay hidden' } } };

function completePlayer() {
  return {
    ...createEmptyPlayer(),
    id: 'player-1',
    name: 'Arannis',
    gender: 'non-binary',
    background: 'A scholar.',
    locations: [{ id: '', clientId: 'location-1', name: 'Waterdeep', relation: 'Home', background: 'A harbor city.' }],
    titles: ['Sage'],
    races: ['Elf'],
    alignment: 'neutral good',
    classes: ['Wizard'],
    level: 5,
    hp: 20,
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
  };
}

function workflowCallbacks() {
  return {
    onFailure: vi.fn(),
    onSuccess: vi.fn(),
  };
}

function expectUnavailableFailure(
  completed: boolean,
  callbacks: ReturnType<typeof workflowCallbacks>,
) {
  expect(completed).toBe(false);
  expect(callbacks.onFailure).toHaveBeenCalledOnce();
  expect(callbacks.onFailure).toHaveBeenCalledWith(GENERATION_UNAVAILABLE_MESSAGE);
  expect(callbacks.onSuccess).not.toHaveBeenCalled();
}

describe('generation 503 behavior', () => {
  beforeEach(() => {
    apiPostMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows the failure popup and preserves the NPC draft when background generation returns 503', async () => {
    const draft = { ...createEmptyNpc(), id: 'npc-1', name: 'Draft NPC' };
    const before = structuredClone(draft);
    const callbacks = workflowCallbacks();
    apiPostMock.mockRejectedValue(unavailable);

    const completed = await runGenerationWorkflow({
      info: draft,
      kind: 'npcs',
      imageGenerationEnabled: false,
      ...callbacks,
    });

    expectUnavailableFailure(completed, callbacks);
    expect(apiPostMock).toHaveBeenCalledWith('/api/npcs/generation/background', expect.any(Object));
    expect(draft).toEqual(before);
  });

  it('shows the failure popup and preserves the player draft when stats generation returns 503', async () => {
    const draft = { ...completePlayer(), str: 0 };
    const before = structuredClone(draft);
    const callbacks = workflowCallbacks();
    apiPostMock.mockRejectedValue(unavailable);

    const completed = await runGenerationWorkflow({
      info: draft,
      kind: 'players',
      imageGenerationEnabled: false,
      ...callbacks,
    });

    expectUnavailableFailure(completed, callbacks);
    expect(apiPostMock).toHaveBeenCalledWith('/api/players/generation/stats', expect.any(Object));
    expect(draft).toEqual(before);
  });

  it('discards temporary background data and preserves the player draft when appearance returns 503', async () => {
    const draft = { ...completePlayer(), name: '', image_url: '' };
    const before = structuredClone(draft);
    const callbacks = workflowCallbacks();
    apiPostMock.mockImplementation((url: string) => {
      if (url === '/api/players/generation/background') {
        return Promise.resolve({ data: { name: 'Temporary Generated Name' } });
      }
      if (url === '/api/players/generation/appearance') return Promise.reject(unavailable);
      throw new Error(`Unexpected generation request: ${url}`);
    });

    const completed = await runGenerationWorkflow({
      info: draft,
      kind: 'players',
      imageGenerationEnabled: true,
      ...callbacks,
    });

    expectUnavailableFailure(completed, callbacks);
    expect(apiPostMock).toHaveBeenNthCalledWith(1, '/api/players/generation/background', expect.any(Object));
    expect(apiPostMock).toHaveBeenNthCalledWith(2, '/api/players/generation/appearance', expect.objectContaining({
      name: 'Temporary Generated Name',
    }));
    expect(draft).toEqual(before);
    expect(draft.name).toBe('');
  });
});
