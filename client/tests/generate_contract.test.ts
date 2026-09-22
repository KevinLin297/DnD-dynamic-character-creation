import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyChar } from '../src/components/character_info';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../api', () => ({ default: { post } }));

import { generate_appearance, generate_background, generate_stats } from '../src/hooks/generate';

describe('generation request and response contracts', () => {
  beforeEach(() => post.mockReset());

  it('sends the rolled stats to the bonus allocation endpoint', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    post.mockResolvedValue({ data: { str: 6, dex: 4, con: 4, int: 4, wis: 4, cha: 4 } });
    const char = { ...createEmptyChar(), level: 5, classes: ['Fighter'] };
    await generate_stats(char);
    expect(post).toHaveBeenCalledWith('/api/characters/generation/stats', expect.objectContaining({
      stats: { str: 4, dex: 4, con: 4, int: 4, wis: 4, cha: 4 },
      classes: ['Fighter'], ASbonuses: 1,
    }));
    random.mockRestore();
  });

  it('roundtrips physical description in background generation', async () => {
    post.mockResolvedValue({ data: { ...createEmptyChar(), physical_description: 'Blue cloak' } });
    const result = await generate_background({ ...createEmptyChar(), physical_description: 'Blue cloak' });
    expect(post.mock.calls[0][1]).toMatchObject({ physical_description: 'Blue cloak' });
    expect(result.physical_description).toBe('Blue cloak');
  });

  it('stores both generated image URL and path', async () => {
    post.mockResolvedValue({ data: { image_url: 'https://example.test/image.png', image_path: 'user-1/image.png' } });
    const result = await generate_appearance(createEmptyChar());
    expect(result).toMatchObject({ image_url: 'https://example.test/image.png', image_path: 'user-1/image.png' });
  });
});
