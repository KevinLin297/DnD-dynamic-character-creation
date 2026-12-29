# Character and encounter rules

Use this file when implementing player and enemy creation, sheets, generation and combat. These are this app's house rules. A change to a number, target or resource cost should update the corresponding code and boundary tests in the same change.

## Character creation

- A player owns their saved sheet. A saved NPC has an owner and a disposition of enemy, neutral or ally. A player joining a session controls their own seated player. The DM controls encounter NPCs.
- The DM can spawn a named NPC with 1–500 HP or use Goblin (7), Wolf (11) or Skeleton (13). New mobs start at full HP with no slots. Their default disposition is enemy.
- Importing an owned NPC copies its current and maximum HP, disposition and remaining slots. Damage, healing and casts affect the copy. The DM can change its disposition. Map outlines, party entries and damage targets follow live disposition. Friendly (A) is green, neutral (N) is amber and enemy (E) is red. Friendly fire is allowed. The DM chooses targets manually.
- Sheets support levels 0–20. Level 0 has no slots. Complete generation fills an unset level with at least 1 and enough levels for the selected classes. A manual roll at level 0 uses level 1.
- Ability scores are integers from 0 to 20. The six scores are Strength, Dexterity, Constitution, Intelligence, Wisdom and Charisma. **Roll all abilities** rolls four six-sided dice per score and discards the lowest. Automatic stat generation fills missing low values with 4–17 before any suggested bonuses.
- The creation form allows one total point above 18 at each of levels 4, 8, 12, 16 and 19. For example two scores of 19 require at least level 8. Each score still caps at 20.
- The form requires at least one level per class when multiclassing. Each listed prerequisite must be 13 or higher. Single-class sheets skip this check.

| Class | Hit die | Multiclass prerequisite | Slot progression |
| --- | --- | --- | --- |
| Barbarian | d12 | STR | None |
| Bard | d8 | CHA | Full |
| Cleric | d8 | WIS | Full |
| Druid | d8 | WIS | Full |
| Fighter | d10 | STR or DEX | None |
| Monk | d8 | DEX and WIS | None |
| Paladin | d10 | STR and CHA | Half |
| Ranger | d10 | DEX and WIS | Half |
| Rogue | d8 | DEX | None |
| Sorcerer | d6 | CHA | Full |
| Warlock | d8 | CHA | Pact |
| Wizard | d6 | INT | Full |

### Hit points and checks

1. Compute the base modifier as `floor((score - 10) / 2)`. Checks add equipped item, status and passive modifiers for the chosen ability. Unequipped inventory contributes nothing. Each item occupies at most one compatible equipment slot.
2. Use the largest recognized class hit die. The first level grants its maximum plus the Constitution modifier. Each later level rolls the die and adds that modifier. Each level grants at least 1 HP. Generation starts at full HP. An unknown class rolls d6 and the creation form allows up to d12.
3. The form checks maximum HP against level times the largest possible per-level gain. The API enforces integer HP with `0 ≤ current ≤ maximum ≤ 500`. Level-specific HP, ability bonus and multiclass prerequisites are form checks.
4. Damage stops at zero and healing stops at maximum. A creature at zero cannot move or attack. See the zero HP rules below. Manual HP corrections on one's own sheet and DM healing accept 1–500. They do not define attack damage.
5. Status names are case-insensitive for duplicate play actions. A sheet holds up to 50 statuses. A single modifier ranges from −20 to +20. Status names alone do not impose movement or damage effects.

## Zero HP

- An encounter NPC at 0 HP becomes a corpse (C). Show a skull and a dashed gray outline regardless of its previous disposition or icon. The corpse remains on its square, loses its turn and cannot be targeted, moved, healed, edited or used by the DM. Ending the encounter clears it.
- Replace a downed player's sheet with the saving throw dialog. On each of their turns roll one server-generated d20. A result of 10–20 is one success. Lower results count as attempts. No modifiers, rerolls or special natural rolls apply.
- Each throw ends the active turn automatically, including on recovery. Persist results across reloads. The third success, including on attempt six, immediately restores exactly 1 HP and clears the set.
- An active encounter NPC can attack an already downed player within reach. A hit uses the normal action and any required spell slot. Record one failed attempt regardless of damage. A blow that first reduces HP to zero does not count as a failed attempt.
- With fewer than three successes after six attempts, skip the player's remaining turns. Ending combat clears the failed set and leaves HP at zero. Outside combat, allow another set without turn restrictions. The standalone sheet cannot bypass an active encounter's turn checks.
- Example rolls of 10, 9, 15, 1, 2, 10 revive the player on the last attempt. Six rolls of 9 leave the player down.

## Map and turn order

- The map has 16 columns and 12 rows. Each square is 5 ft. Attack distance is `5 × max(abs(column difference), abs(row difference))`. Diagonals cost the same as straight steps. A1 to G7 is 30 ft. P1 to A2 is 75 ft.
- Setup allows unlimited movement along open paths. During rounds each turn allows one move up to 30 ft (six squares) and one action in either order. A first placement for an unplaced token spends the move. Tokens can pass over occupied cells but cannot end on them. Players and NPCs take the shortest open route. A diagonal requires both adjacent side squares to be open. Obstacles block movement but do not affect attacks or provide cover.
- Each session starts on a random Woodland, Highlands, Ruins, Desert, Glacier, Marsh or Volcanic map. Trees, mountains, walls, cacti, ice spires, reed beds and lava vents are impassable. Gold chests are walkable. A conscious player standing on one can pick up the item during setup or on their turn without spending an action. The item goes into their inventory and disappears for everyone.
- The DM can confirm Traverse to generate a different area. Uncollected items are left behind. Token positions, combat order and spent moves and actions carry over.
- Players act in join order. The DM then takes a separate turn for each living NPC in spawn or import order, regardless of disposition. Only the active NPC can move, attack, cast or heal during its turn. Each new NPC turn resets both allowances. Switching sheets never refreshes either allowance.
- Attacking, casting, spending a slot, healing or marking an action used consumes the action in combat. A cast spends one action total. A rejected command spends nothing. Ending a turn forfeits remaining allowances. Ending the encounter removes the encounter copies.
- The server checks session membership, controlled attacker, turn token, active seat, target and available resources. A stale command must be retried from the current state.

## Attacks and basic spells

Choose one other living creature. In a session both tokens must be placed on the same map. The indicated reach includes its endpoint. Outside a session both sheets must be owned by the caller. Standalone attacks have no map distance and cannot involve players in active combat.

| Action | Type | Reach | Damage | Cost |
| --- | --- | ---: | --- | --- |
| Blade | Slashing | 5 ft | 1d10, 1–10 HP | Action |
| Bow | Piercing | 80 ft | 1d8, 1–8 HP | Action |
| Ember Lance | Fire | 30 ft | 1d12, 1–12 HP | Action + 1 slot |
| Frost Needle | Cold | 60 ft | 1d10, 1–10 HP | Action + 1 slot |
| Storm Arc | Lightning | 90 ft | 1d8, 1–8 HP | Action + 1 slot |
| Dawn Hammer | Radiant | 20 ft | 1d12, 1–12 HP | Action + 1 slot · Cleric or Paladin |
| Briar Snare | Piercing | 70 ft | 1d10, 1–10 HP | Action + 1 slot · Druid or Ranger |
| Dread Echo | Psychic | 90 ft | 1d8, 1–8 HP | Action + 1 slot · Bard or Warlock |
| Rift Bolt | Force | 45 ft | 1d12, 1–12 HP | Action + 1 slot · Sorcerer or Wizard |

Select an attack and a target, then press the attack button once. The API rolls the indicated die and applies that amount in the same action. Client-supplied attack amounts are rejected. The result displays the actual roll and damage type. An omitted attack defaults to Bow. No equipment is required. There is no separate hit roll, critical, resistance, splash damage or ability bonus to damage. Damage type identifies the profile. One cast hits one target once.

**Example.** From A1, an enemy on H1 is 35 ft away. Ember Lance is out of range. Move to B1 and cast for up to 12 fire damage, or stay put and use Frost Needle for up to 10 cold damage.

## Spell allocation

Changing class or level in creation and completing generation fill the new allocation. Editing unrelated fields preserves spent slots. Each saved count represents remaining uses, from zero through its capacity. The API checks saves and restores. During rounds players cannot restore slots. Outside combat Restore adds one up to the cap. Use spends one for a manually resolved spell. A basic spell automatically spends a slot, so do not also press Use.

All casters know Ember Lance, Frost Needle and Storm Arc. Each additional spell requires either listed class. Multiclass characters combine access across their classes. Imported NPCs keep their classes and slots from the time of import. The UI spends the lowest available slot. A higher slot does not add damage. All slots are tracked by spell level 1–9. Read each row left to right starting at spell level 1. Unlisted levels have zero capacity.

| Character level | Full | Half | Pact |
| ---: | --- | --- | --- |
| 1 | 2 | — | 1 |
| 2 | 3 | 2 | 2 |
| 3 | 4, 2 | 3 | 0, 2 |
| 4 | 4, 3 | 3 | 0, 2 |
| 5 | 4, 3, 2 | 4, 2 | 0, 0, 2 |
| 6 | 4, 3, 3 | 4, 2 | 0, 0, 2 |
| 7 | 4, 3, 3, 1 | 4, 3 | 0, 0, 0, 2 |
| 8 | 4, 3, 3, 2 | 4, 3 | 0, 0, 0, 2 |
| 9 | 4, 3, 3, 3, 1 | 4, 3, 2 | 0, 0, 0, 0, 2 |
| 10 | 4, 3, 3, 3, 2 | 4, 3, 2 | 0, 0, 0, 0, 2 |
| 11 | 4, 3, 3, 3, 2, 1 | 4, 3, 3 | 0, 0, 0, 0, 3 |
| 12 | 4, 3, 3, 3, 2, 1 | 4, 3, 3 | 0, 0, 0, 0, 3 |
| 13 | 4, 3, 3, 3, 2, 1, 1 | 4, 3, 3, 1 | 0, 0, 0, 0, 3 |
| 14 | 4, 3, 3, 3, 2, 1, 1 | 4, 3, 3, 1 | 0, 0, 0, 0, 3 |
| 15 | 4, 3, 3, 3, 2, 1, 1, 1 | 4, 3, 3, 2 | 0, 0, 0, 0, 3 |
| 16 | 4, 3, 3, 3, 2, 1, 1, 1 | 4, 3, 3, 2 | 0, 0, 0, 0, 3 |
| 17 | 4, 3, 3, 3, 2, 1, 1, 1, 1 | 4, 3, 3, 3, 1 | 0, 0, 0, 0, 4 |
| 18 | 4, 3, 3, 3, 3, 1, 1, 1, 1 | 4, 3, 3, 3, 1 | 0, 0, 0, 0, 4 |
| 19 | 4, 3, 3, 3, 3, 2, 1, 1, 1 | 4, 3, 3, 3, 2 | 0, 0, 0, 0, 4 |
| 20 | 4, 3, 3, 3, 3, 2, 2, 1, 1 | 4, 3, 3, 3, 2 | 0, 0, 0, 0, 4 |

For multiclass sheets, trim and deduplicate names ignoring case. Divide total levels evenly in listed order, giving one extra to each earliest class until the remainder is exhausted. Add all full-caster levels and half of each half-caster's levels rounded down separately. Look up that total in Full. Add Warlock pact slots at the Warlock's assigned level. Other classes contribute zero. A level 5 Wizard/Ranger gets Wizard 3 and Ranger 2, giving full-caster level 4 and slots 4, 3.

## Implementation and verification

- [Creation checks](client/src/validation/validChar.ts), [rolls](client/src/components/characterRolls.ts), [generation](client/src/services/generate.ts) and [sheet reducer](client/src/reducers/infoReducer.ts) implement creation. [API schemas](server/validation/schemas.js) bound writes.
- [Slot allocation](client/src/components/spellSlots.ts) and [attack profiles](client/src/components/attacks.json) have matching copies under `server/services` for independent Docker builds. [Parity tests](server/tests/rules.test.js) check both and the SQL attack values.
- Apply [session terrain](supabase/migrations/202612240003_session_terrain.sql) after the death save migration to enable shared maps and pickups. Then apply [biomes and spells](supabase/migrations/202612270001_biomes_and_spells.sql).
- Apply [combat rules](supabase/migrations/202612190001_combat_rules.sql) and then [individual turns and saving throws](supabase/migrations/202612190002_individual_turns.sql) after the earlier session migrations before using the new API. The database locks the session for movement and attacks. [Session tests](server/tests/sessionRoutes.test.js) exercise the migration in local PostgreSQL via PGlite.
- After biomes and spells, apply the [sheet transactions](supabase/migrations/202612280001_sheet_transactions.sql), [session dispatch](supabase/migrations/202612280002_session_dispatch.sql), [portrait lifecycle](supabase/migrations/202612280003_portrait_lifecycle.sql) and [sheet locking](supabase/migrations/202612280004_sheet_lock_order.sql) migrations in order. A player needs positive maximum HP to join. Re-save older 0/0 players to roll starting HP. Players at zero current HP with positive maximum HP retain their death saves.
- Existing records are not rewritten. Re-save legacy sheets with excessive slots before combat. Encounter copies already present when the migration runs have empty slot pools until reimported.
- Run `npm run lint`, `npm test` and `npm run build` in `client`, and `npm test` in `server`. Cover both sides of reach and damage limits, the final slot, rejected commands, turn changes, and NPC copy isolation.
