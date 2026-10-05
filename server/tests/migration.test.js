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
const skillsMigration = readFileSync(
  new URL('../../supabase/migrations/202609270001_character_skills.sql', import.meta.url),
  'utf8',
).toLowerCase();
const itemDescriptionsMigration = readFileSync(
  new URL('../../supabase/migrations/202610020001_item_descriptions.sql', import.meta.url),
  'utf8',
).toLowerCase();
const equipmentMigration = readFileSync(
  new URL('../../supabase/migrations/202610040001_equipment_and_effect_modifiers.sql', import.meta.url),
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

describe('skills migration', () => {
  it('enforces polymorphic ownership, cascading cleanup, RLS, indexes, and grants', () => {
    expect(skillsMigration.trim().startsWith('begin;')).toBe(true);
    expect(skillsMigration.trim().endsWith('commit;')).toBe(true);
    expect(skillsMigration).toContain('create table public.skills');
    expect(skillsMigration).toContain('num_nonnulls(player_id, npc_id) = 1');
    expect(skillsMigration.match(/on delete cascade/g)).toHaveLength(2);
    expect(skillsMigration).toContain('create index skills_player_id_idx');
    expect(skillsMigration).toContain('create index skills_npc_id_idx');
    expect(skillsMigration).toContain('alter table public.skills enable row level security');
    expect(skillsMigration.match(/create policy/g)).toHaveLength(4);
    expect(skillsMigration).toContain('players.user_id = auth.uid()');
    expect(skillsMigration).toContain('npcs.user_id = auth.uid()');
    expect(skillsMigration).toContain('to authenticated, service_role');
    expect(skillsMigration).toContain('sequence public.skills_id_seq');
    expect(skillsMigration).not.toContain('passive');
  });
});

describe('item descriptions migration', () => {
  it('adds a backwards-compatible bounded description column', () => {
    expect(itemDescriptionsMigration.trim().startsWith('begin;')).toBe(true);
    expect(itemDescriptionsMigration.trim().endsWith('commit;')).toBe(true);
    expect(itemDescriptionsMigration).toContain("add column description text not null default ''");
    expect(itemDescriptionsMigration).toContain('char_length(description) <= 500');
  });
});

describe('equipment and effect modifiers migration', () => {
  it('preserves legacy statuses while constraining item types, quantities, equipment, and modifiers', () => {
    expect(equipmentMigration.trim().startsWith('begin;')).toBe(true);
    expect(equipmentMigration.trim().endsWith('commit;')).toBe(true);
    expect(equipmentMigration).toContain('add column quantity integer not null default 1');
    expect(equipmentMigration).toContain('items_type_allowed');
    expect(equipmentMigration).toContain('skills_modifier_bounds');
    expect(equipmentMigration).toContain('from unnest(character.statuses)');
    expect(equipmentMigration).toContain('add column equipped_items jsonb not null');
    expect(equipmentMigration).toContain('players_equipped_items_shape');
    expect(equipmentMigration).toContain('npcs_equipped_items_shape');
  });
});
