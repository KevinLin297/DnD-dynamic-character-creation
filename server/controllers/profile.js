import { signedImage, ownsImage, reclaimPortraits } from '../services/images.js';
import crypto from 'crypto';
import { supabase } from '../supabaseAdmin.ts';

export async function get_profile(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const { data, error } = await supabase.from('profiles')
      .select('username').eq('id', req.user.id).maybeSingle();
    if (error) return res.status(500).json({ error: 'Unable to load profile' });
    return res.json({ username: data?.username ?? null });
  } catch {
    return res.status(500).json({ error: 'Unable to load profile' });
  }
}

export async function set_username(req, res) {
  res.set('Cache-Control', 'no-store');
  const id = req.user.id;
  const { username } = req.validated.body;
  const failure = () => res.status(500).json({ error: 'Unable to save username' });
  try {
    const profiles = supabase.from('profiles');
    const { data: current, error: lookupError } = await profiles.select('username').eq('id', id).maybeSingle();
    if (lookupError) return failure();
    if (current?.username?.trim()) return res.json({ username: current.username });

    // Match the exact value we read so two setup tabs cannot rename each other.
    let write;
    if (current) {
      const update = profiles.update({ username }).eq('id', id);
      write = current.username === null ? update.is('username', null) : update.eq('username', current.username);
    } else {
      write = profiles.insert({ id, username });
    }
    const { data, error } = await write.select('username').maybeSingle();
    if (error?.code === '23505' || (!error && !data)) {
      return res.status(409).json({ error: 'Username unavailable or profile changed' });
    }
    if (error || !data?.username?.trim()) return failure();
    return res.json({ username: data.username });
  } catch {
    return failure();
  }
}

export async function get_profile_picture(req, res) {
  res.set('Cache-Control', 'no-store');
  const bucket = supabase.storage.from('char_images');
  const folder = `${req.user.id}/profile`;
  const { data, error } = await bucket.list(folder, { search: 'portrait' });
  if (error) return res.status(500).json({ error: 'Unable to load profile picture' });
  const portrait = data.find(file => file.name === 'portrait');
  if (!portrait) return res.json({ imageUrl: null });
  return res.json({ imageUrl: await signedImage(folder + '/portrait') });
}

export async function put_profile_picture(req, res) {
  const { buffer, mimeType } = req.validated.file;
  const bucket = supabase.storage.from('char_images');
  const path = `${req.user.id}/profile/portrait`;
  const { error } = await bucket.upload(path, buffer, { contentType: mimeType, upsert: true, cacheControl: '0' });
  if (error) return res.status(500).json({ error: 'Unable to save profile picture' });
  return res.json({ imageUrl: await signedImage(path) });
}

export async function submit_image(req, res) {
  try {
    const file = req.validated.file;
    const filePath = `${req.user.id}/${crypto.randomUUID()}.${file.extension}`;
    void reclaimPortraits(req.user.id);
    const staged = await supabase.rpc('stage_portrait', { p_user: req.user.id, p_path: filePath });
    if (staged.error) throw staged.error;
    const { error } = await supabase.storage.from('char_images').upload(filePath, file.buffer, {
      contentType: file.mimeType,
      cacheControl: '0', upsert: false,
    });
    if (error) return res.status(500).json({ error: 'Failed to upload image' });
    return res.json({ imageUrl: await signedImage(filePath), imagePath: filePath });
  } catch (error) {
    console.error('Error uploading image:');
    return res.status(500).json({ error: 'An unexpected error occurred' });
  }
}

export async function refresh_image(req, res) {
  const { path } = req.validated.body;
  if (!ownsImage(req.user.id, path)) return res.status(404).json({ error: 'Image unavailable' });
  return res.json({ imageUrl: await signedImage(path) });
}
