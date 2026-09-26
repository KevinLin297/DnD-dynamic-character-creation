import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  new URL('../../supabase/migrations/202609190001_split_players_and_npcs.sql', import.meta.url),
  'utf8',
).toLowerCase();
const playDataMigration = readFileSync(
  new URL('../../supabase/migrations/202609260001_character_play_data.sql', import.meta.url),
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

describe('play data migration', () => {
  it('preserves HP and adds constrained shared play data', () => {
    expect(playDataMigration).toContain('rename column hp to max_hp');
    expect(playDataMigration).toContain('set current_hp = max_hp');
    expect(playDataMigration).toContain('create table public.items');
    expect(playDataMigration).toContain('num_nonnulls(player_id, npc_id) = 1');
    expect(playDataMigration).toContain('on delete cascade');
    expect(playDataMigration).toContain('alter table public.items enable row level security');
  });
});
