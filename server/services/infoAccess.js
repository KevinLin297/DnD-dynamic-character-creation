export async function checkInfoAccess(supabase, table, infoId, userId) {
  if (userId === 0) throw new Error('User ID cannot be zero.');
  if (!infoId) throw new Error('Record ID must be provided.');
  if (!userId) throw new Error('User ID must be provided.');
  if (!['players', 'npcs'].includes(table)) throw new Error('Unsupported record table.');
  if (infoId === 0 || infoId === '0') return null;

  const { data, error } = await supabase
    .from(table)
    .select('id, user_id')
    .eq('id', infoId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}
