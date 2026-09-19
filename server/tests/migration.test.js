import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  new URL('../../supabase/migrations/202609190001_split_players_and_npcs.sql', import.meta.url),
  'utf8',
).toLowerCase();

describe('player and NPC split migration', () => {
  it('removes the legacy default and rejects null NPC types before adding the allowlist', () => {
    const dropDefault = migration.indexOf('alter table public.npcs alter column type drop default;');
    const setNotNull = migration.indexOf('alter table public.npcs alter column type set not null;');
    const allowlist = migration.indexOf('add constraint npcs_type_allowed');

    expect(dropDefault).toBeGreaterThan(-1);
    expect(setNotNull).toBeGreaterThan(dropDefault);
    expect(allowlist).toBeGreaterThan(setNotNull);
    expect(migration).toContain("check (type in ('non-player enemy', 'non-player neutral', 'non-player ally'))");
  });
});
