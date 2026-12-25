import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyNpc, createEmptyPlayer } from '../src/components/player_info';

const { apiPostMock } = vi.hoisted(() => ({ apiPostMock: vi.fn() }));
vi.mock('../src/api', () => ({ default: { post: apiPostMock } }));

import { GENERATION_UNAVAILABLE_MESSAGE, runGenerationWorkflow } from '../src/services/generate';

describe('generation failure behavior', () => {
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => { apiPostMock.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it.each([['players', createEmptyPlayer()], ['npcs', createEmptyNpc()]])('preserves a %s draft and reports a sanitized 503', async (kind, draft) => {
    const before = structuredClone(draft);
    const onFailure = vi.fn();
    const onSuccess = vi.fn();
    apiPostMock.mockRejectedValue({ response: { status: 503, data: { error: 'private provider detail' } } });
    await expect(runGenerationWorkflow({ info: draft, kind: kind as 'players' | 'npcs', onFailure, onSuccess })).resolves.toBe(false);
    expect(onFailure).toHaveBeenCalledWith(GENERATION_UNAVAILABLE_MESSAGE);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(draft).toEqual(before);
  });
});
