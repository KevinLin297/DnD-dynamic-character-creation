import { supabase } from '../supabaseAdmin.ts';

export function ownsImage(userId, path) {
  return typeof path === 'string' && path.startsWith(userId + '/') &&
    /^[A-Za-z0-9_-]+\.(jpg|jpeg|png|gif|webp)$/.test(path.slice(userId.length + 1));
}

export async function signedImage(path) {
  const { data, error } = await supabase.storage.from('char_images').createSignedUrl(path, 1800);
  if (error || !data?.signedUrl) throw new Error('Image unavailable');
  return data.signedUrl;
}

export async function withImages(rows, userId) {
  const paths = [...new Set(rows.map(row => row.image_path).filter(path => ownsImage(userId, path)))];
  const urls = new Map();
  for (let i = 0; i < paths.length; i += 100) {
    // An unavailable signing service must not obscure an already committed save.
    const { data } = await supabase.storage.from('char_images').createSignedUrls(paths.slice(i, i + 100), 1800)
      .catch(() => ({ data: [] }));
    for (const entry of data ?? []) {
      if (!entry.error && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
    }
  }
  return rows.map(row => {
    if (!('image_path' in row || 'image_url' in row)) return row;
    const path = ownsImage(userId, row.image_path) ? row.image_path : '';
    return { ...row, image_path: path, image_url: urls.get(path) ?? '' };
  });
}

export async function reclaimPortraits(userId) {
  try {
    const { data, error } = await supabase.rpc('claim_portraits', { p_user: userId });
    if (error) throw error;
    const paths = data.filter(path => ownsImage(userId, path));
    if (!paths.length) return;
    const removal = await supabase.storage.from('char_images').remove(paths);
    if (removal.error) throw removal.error;
    const result = await supabase.rpc('finish_portraits', { p_user: userId, p_paths: paths });
    if (result.error) throw result.error;
  } catch {
    // The claim expires automatically. Cleanup runs independently of the current upload.
    console.warn('Portrait cleanup deferred');
  }
}
