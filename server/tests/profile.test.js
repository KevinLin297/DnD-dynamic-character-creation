import { withImages } from '../services/images.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from, storage } = vi.hoisted(() => ({ from: vi.fn(), storage: { from: vi.fn() } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ from, storage })) }));
vi.mock('@google/genai', () => ({ GoogleGenAI: vi.fn(function GoogleGenAI() {}) }));
import { get_profile, get_profile_picture, put_profile_picture, set_username } from '../controllers/profile.js';
import { contracts } from '../validation/schemas.js';

describe('username setup', () => {
  async function save(current, result = { data: { username: 'Mage' } }) {
    const query = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(), insert: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValueOnce(current).mockResolvedValueOnce(result),
    };
    from.mockReturnValue(query);
    const res = { set: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
    const body = contracts.username.body.parse({ username: ' Mage ' });
    await set_username({ user: { id: 'owner' }, validated: { body } }, res);
    return { query, res };
  }

  it('rejects invalid names and client-supplied IDs', () => {
    for (const body of [{ username: '  ' }, { username: 'x'.repeat(33) }, { username: 'a\nb' }, { username: 'Mage', id: 'other' }]) {
      expect(contracts.username.body.safeParse(body).success).toBe(false);
    }
  });

  it('fills only the signed-in user’s empty field', async () => {
    const { query, res } = await save({ data: { username: null } });
    expect(query.update).toHaveBeenCalledWith({ username: 'Mage' });
    expect(query.eq).toHaveBeenNthCalledWith(2, 'id', 'owner');
    expect(query.is).toHaveBeenCalledWith('username', null);
    expect(res.json).toHaveBeenCalledWith({ username: 'Mage' });
  });

  it('creates missing rows and handles a concurrent insert', async () => {
    const { query, res } = await save({ data: null }, { error: { code: '23505' } });
    expect(query.insert).toHaveBeenCalledWith({ id: 'owner', username: 'Mage' });
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('never overwrites an existing name or inserts after a failed lookup', async () => {
    for (const result of [{ data: { username: 'Rogue' } }, { error: { message: 'private' } }]) {
      const { query, res } = await save(result);
      expect(query.update).not.toHaveBeenCalled();
      expect(query.insert).not.toHaveBeenCalled();
      if (result.error) expect(res.status).toHaveBeenCalledWith(500);
      else expect(res.json).toHaveBeenCalledWith(result.data);
    }
  });
});

it('saves replacement portraits to the signed-in user’s path and reads them back', async () => {
  const bucket = {
    upload: vi.fn().mockResolvedValue({ error: null }),
    list: vi.fn().mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [{ name: 'portrait', updated_at: 'today' }] }),
    createSignedUrl: vi.fn(() => ({ data: { signedUrl: 'https://example.test/portrait' } })),
  };
  storage.from.mockReturnValue(bucket);
  const req = { user: { id: 'owner' }, validated: { file: { buffer: Buffer.from('image'), mimeType: 'image/png' } } };
  const res = { set: vi.fn(), json: vi.fn() };
  await get_profile_picture(req, res);
  expect(res.json).toHaveBeenLastCalledWith({ imageUrl: null });
  await put_profile_picture(req, res);
  expect(bucket.upload).toHaveBeenCalledWith('owner/profile/portrait', req.validated.file.buffer,
    expect.objectContaining({ upsert: true, contentType: 'image/png' }));
  await get_profile_picture(req, res);
  expect(bucket.list).toHaveBeenCalledWith('owner/profile', { search: 'portrait' });
  expect(bucket.createSignedUrl).toHaveBeenCalledWith('owner/profile/portrait', 1800);
  expect(res.json).toHaveBeenLastCalledWith({ imageUrl: 'https://example.test/portrait' });
});

describe('profile endpoint', () => {
  beforeEach(() => from.mockReset());

  async function request(result) {
    const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result) };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    from.mockReturnValue(query);
    const res = { set: vi.fn(), status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    await get_profile({ user: { id: 'authenticated-user' }, query: { id: 'other-user' } }, res);
    return { query, res };
  }

  it('selects only the authenticated user username and prevents HTTP caching', async () => {
    const { query, res } = await request({ data: { username: 'Archer' }, error: null });
    expect(from).toHaveBeenCalledWith('profiles');
    expect(query.select).toHaveBeenCalledWith('username');
    expect(query.eq).toHaveBeenCalledWith('id', 'authenticated-user');
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(res.json).toHaveBeenCalledWith({ username: 'Archer' });
  });

  it('returns null for a missing profile', async () => {
    const { res } = await request({ data: null, error: null });
    expect(res.json).toHaveBeenCalledWith({ username: null });
  });

  it('does not expose database error details', async () => {
    const { res } = await request({ data: null, error: { message: 'private database detail' } });
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unable to load profile' });
  });

  it('handles unexpected database failures', async () => {
    const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockRejectedValue(new Error('private detail')) };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    from.mockReturnValue(query);
    const res = { set: vi.fn(), status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    await get_profile({ user: { id: 'user' } }, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Unable to load profile' });
  });
});

it('only signs owned images and discards submitted URLs and traversal paths', async () => {
  const createSignedUrls = vi.fn().mockResolvedValue({ data: [{ path: 'owner/photo.png', signedUrl: 'temporary' }] });
  storage.from.mockReturnValue({ createSignedUrls });
  const rows = ['owner/photo.png', 'other/photo.png', 'owner/../other/photo.png', 'owner/%2e%2e%2Fsecret.png']
    .map(image_path => ({ image_path, image_url: 'untrusted' }));
  const result = await withImages(rows, 'owner');
  expect(createSignedUrls).toHaveBeenCalledExactlyOnceWith(['owner/photo.png'], 1800);
  expect(result.map(row => row.image_url)).toEqual(['temporary', '', '', '']);
});
