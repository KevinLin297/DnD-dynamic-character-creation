# Refactoring audit for the character creator

December 28, 2026 · development · commit `7c75181`

## Remediation and local review

The numbered findings and baseline results below describe the original checkout. The following changes are in the working tree. They require a coordinated schema, API and client release. No hosted data was changed.

| Findings | Changes | Evidence |
| --- | --- | --- |
| 1-5 | Enforce playable seats, roll HP for legacy players, support 2 MiB sheet writes, transact sheet and child updates, use cascades, reject stale saves and play updates | [Database regression tests](server/tests/sheetDatabase.test.js), [route tests](server/tests/routes.test.js) |
| 6-9 | Separate account caches, guard delayed responses, preserve persisted child IDs as decimal strings, split draft and response validation, scope retry keys to owner and payload | [API tests](client/tests/api.test.ts), [validation tests](client/tests/validation.test.ts), database round trips |
| 10-12 | Validate generation, isolate drafts, collection editors and previews, recover old drafts, stage and reclaim portraits | [Rendered interactions](client/tests/sheetInteraction.test.tsx), [generation tests](client/tests/generate.test.ts), database lifecycle tests |
| 13-17 | Simplify dispatch and snapshots, remove the roster cache, refresh by sheet revision, retry temporary socket failures, share quotas with Redis, run every migration against a legacy fixture | [Session tests](server/tests/sessionRoutes.test.js), [socket tests](server/tests/sessionSockets.test.js), [quota tests](server/tests/quotaStore.test.js), database regression tests |
| 18-20 | Replace implementation assertions with interactions, split route bundles and editor CSS, narrow list queries, separate domain and wire code, exercise rule parity, repair package scripts | [Rules tests](server/tests/rules.test.js), rendered interactions, production build and root test command |

Local validation passed with 158 client and 171 server tests. Client lint, test type checking, production build, root tests and Git whitespace checks passed. The largest minified JavaScript chunk fell from 758.74 kB to 198.41 kB. This measures chunk size only.

### Release verification still needed

- Follow the [setup and migration notes](README.md#sheet-storage-and-request-limits). Check the actual legacy schema, cascades, service privileges and private Storage configuration before rollout. Cleanup is opportunistic on subsequent uploads.
- Repeat on Node 24 and npm 11.6.2. Local checks used Node 26.4.0 and npm 12.0.1.
- Exercise independent database connections, two browsers, provider failures, proxy address handling, replica quotas and Redis outages in an isolated environment. PGlite, jsdom and mocked Redis do not establish those results. Docker Engine was unavailable here.
- Measure cold navigation, rendered layouts, roster transfer sizes and session read counts and latency with multiple viewers. No production performance claims follow from the build.

## Original decision

Prioritize preserving saved data and keeping combat playable. The most consequential coupling is between editing one field and replacing a whole sheet, including all children and live play state. A component split alone leaves this failure mode intact. The cheapest substantive improvement is removing the manual child deletes after verifying the deployed foreign keys.

| Order | Work | Outcome | Relative size |
| ---|---|---|---|
| 1 | Pin and fix the zero-maximum turn, body size and identity failures | Players can finish turns and save supported data | Small to medium |
| 2 | Replace manual deletes, add atomic saves and version checks, serialize play actions | One failed or stale request cannot destroy a newer sheet | Large |
| 3 | Isolate account state, narrow edits, enforce response contracts | Old results cannot overwrite a different account or unrelated changes | Medium to large |
| 4 | Replace brittle tests, then separate editor responsibilities | Move code without pinning its exact text | Medium |
| 5 | Measure session reads and bundle costs before simplifying infrastructure | Fewer redundant reads and lower initial download | Medium |

Sizes describe scope, not elapsed time. A small change fits one boundary. Large items need coordinated database, API and browser changes. Each finding below includes a check to add. The proposed checks have not yet been added.

## Evidence and limits

The initial worktree was clean. The local branch was one commit ahead and three behind the local origin/main reference. No fetch or merge was performed. This report covers the checked-out revision. It supplements the [December 18 audit](CODEBASE_AUDIT.md).

I inventoried 225 tracked files and traced creation, generation, roster operations, sheet editing, play actions, sessions, authentication, images, configuration and their tests. I inspected migration dependencies and executed the session subset with the repository's simulated Auth and Realtime infrastructure. This is a targeted code review with local probes, not an assertion that every branch has been executed.

| Area | Files | Lines |
|---|---:|---:|
| Client TypeScript and TSX under src | 70 | 5,804 |
| Client CSS under src | 16 | 3,862 |
| Server JavaScript and TypeScript excluding tests | 26 | 1,802 |
| SQL migrations | 21 | 2,120 |
| Client test sources | 22 | 2,162 |
| Server test sources including fixture | 24 | 2,127 |

Line counts split on newlines after trimming trailing whitespace and count an empty file as one line. Repeating the older audit's duplicate scan on the 112 application source and style files yielded 48 matching overlapping windows, all between the two spellSlots.ts files. The scan compares seven trimmed lines longer than four characters and excludes JSON. These are overlapping matches in one intentional copy, not 48 separate refactoring tasks.

**Evidence labels** distinguish reproduced behavior from direct observations of code and plausible runtime races. P1 indicates risk of lost work or blocked normal use. P2 indicates correctness, maintainability or scaling concerns. P3 indicates cleanup. No production incident is inferred.

## P1 · Data integrity and playability

### 1. Zero maximum HP blocks the active turn · Reproduced

[Join](supabase/migrations/202612130001_game_sessions.sql#L51) checks ownership. [Initiative](supabase/migrations/202612190002_individual_turns.sql#L8) includes a player at zero HP with fewer than six attempts. [Death saves](supabase/migrations/202612240002_death_save_turns.sql#L100) require a positive maximum. [Next turn](supabase/migrations/202612240002_death_save_turns.sql#L73) requires the roll.

Using the in-memory setup and ordered migration list in [sessionRoutes.test.js](server/tests/sessionRoutes.test.js#L24), I inserted an owned player at 0/0, created a session, joined it and started combat under the service role. The player became active. A roll of 15 returned PT409 “Only downed players can make a saving throw.” Player next returned PT409 “Roll your saving throw first.” DM next returned PT409 “Wait for your turn.” The DM can still finish the encounter. Normal advancement is blocked.

[New player saves](client/src/components/characterRolls.ts#L48) usually roll HP automatically. Existing records are exempt, the schema accepts zero, and [the lobby](client/src/pages/Session.tsx#L68) offers all players. Require positive maximum HP for participation, guard edits while seated and define recovery for existing invalid seats. Preserve legitimate 0/10 death saves. Test joining, changing maximum while seated, resuming a legacy seat and advancing after a valid roll.

### 2. A valid sheet exceeds the HTTP parser limit · Reproduced

[Express](server/server.js#L25) uses the default JSON parser. [Validation](server/validation/schemas.js#L5) allows 100 items and 100 skills with 500-character descriptions. Starting with [the player fixture](server/tests/characterFixture.js), I set HP to 10/10 and filled both arrays with entries named Test, 500 ASCII x characters and zero modifiers. Items were weapons with quantity 1 and effectiveness 1. The update body passed Zod. The installed Express parser rejected the same 132,701 bytes with 413, limit 102,400. Nginx allows 6 MiB for API requests.

Choose a documented aggregate byte budget and align the client, parser and route schemas. Apply a bounded larger parser specifically to sheet and generation routes before any smaller parser consumes their bodies. Include multibyte text, escaping, identifiers and other lists in the calculation. Keep small commands and multipart uploads separate. Test through the real middleware stack at the boundary and show a specific size error in the editor.

### 3. Saves and deletes can commit only part of a sheet · Observed

[saveInfo](server/controllers/characters.js#L45) writes the parent before [syncRows](server/services/characterChildren.js#L51) deletes omitted children and writes each remaining row sequentially. A failed skill write can leave the new parent, locations and inventory committed. Creation tries a compensating delete, including after a failure to read back the result. Updating has no equivalent rollback. A fully populated update can issue 250 individual child writes, three collection deletes and multiple ownership and read requests. Even unchanged children are rewritten.

[deleteInfo](server/controllers/characters.js#L154) deletes three collections before deleting the owner-filtered parent. The migrations already specify cascading deletes for [locations](supabase/migrations/202609190001_split_players_and_npcs.sql#L40), [items](supabase/migrations/202609260001_character_play_data.sql#L82) and [skills](supabase/migrations/202609270001_character_skills.sql#L5).

* First verify the actual foreign keys on a compatible local schema. Replace manual deletion with one owner-filtered parent delete that returns the affected ID. Test both kinds, missing rows, wrong owners, active memberships and imported NPCs.
* Implement create and replace as narrow transactional database functions using explicit tables and columns. Validate ownership and distinct child IDs inside the transaction. Write changes in sets, preserve server-assigned IDs and return the committed aggregate. Keep signing URLs outside the transaction. Define a retry identity for creates when the response is lost.
* Fail a final skill insert deliberately in an isolated test. Assert the entire old aggregate survives and a failed create leaves no record. Preserve the existing missing-skills compatibility policy explicitly or retire it after establishing a supported schema baseline.

### 4. A stale edit can overwrite play state or erase a pickup · Static race

[EffectsEditorModal](client/src/components/EffectsEditorModal.tsx#L17) captures the entire sheet on mount. [SheetSectionEditorModal](client/src/components/SheetSectionEditorModal.tsx#L55) also submits whole sheets for narrow edits. [savePayload](client/src/validation/character.ts#L197) includes HP, slots, equipment and all children. Neither update nor child synchronization checks a base version.

Example outside combat — open the effects editor, collect an item in another tab, then save the old effects draft. The new item is missing from the submitted IDs. The delete in syncRows treats omission as removal. An atomic transaction by itself would still commit this stale change.

Introduce a per-sheet revision that advances on every relevant write, including pickups, combat, child edits and standalone actions. Check it inside the transaction. Return a conflict and preserve the local draft for reload or reconciliation. Prefer explicit section changes for common edits. Never silently retry a stale replacement. Test two editors, a pickup versus an effects edit and a background change versus damage. A session turn token is insufficient because multiple sheet edits can occur in one turn.

### 5. Ordinary play actions can lose updates · Calculation reproduced, interleaving inferred

[playAction](server/controllers/characters.js#L215) reads a row, calculates an absolute patch in [applyPlayAction](server/services/playActions.js#L60), then updates by ID and owner. Running damage 2 and 3 against the same 10 HP snapshot produced patches of 8 and 7. If both writes succeed, the last one wins instead of yielding 5. Status lists, equipment and slot maps have the same pattern. Attack and death-save RPCs already use different paths.

Use atomic commands or compare-and-set against the same sheet revision. Lock session and character rows in a consistent order across sheet writes, triggers and encounter functions. [Player update triggers](supabase/migrations/202612150001_encounters.sql#L43) take session locks, while [encounter damage](supabase/migrations/202612270001_biomes_and_spells.sql#L103) starts with the session. Test two real database connections for damage, final-slot contention, equipment removal and concurrent turn changes. A single PGlite connection cannot establish concurrent lock behavior.

### 6. Account changes can race pending requests · Static race

[App](client/src/App.tsx#L39) clears the query cache on account changes and remounts the account provider. Draft storage is scoped. However, [resource keys](client/src/hooks/characterResource.ts#L17) omit the account, and [save success](client/src/hooks/useSaveCharacter.ts#L18) writes both detail and list data, even creating a missing list. A late result for A can repopulate those keys after B signs in. [The 401 handler](client/src/api.ts#L19) signs out whichever session is current and [clears its drafts](client/src/supabaseClient.ts#L15), even if the failed request used an earlier token.

Scope private queries and mutations to the initiating account or give each account a separate query client. Guard late callbacks and handle expired requests only when the originating session is still current. Coalesce simultaneous sign-outs and surface sign-out failures. Test deferred A success and A 401 after B signs in, plus an old 401 after token refresh. Assert B retains its data, session and drafts. No cross-account incident was observed.

## P2 · Contracts and editor behavior

### 7. Refetching changes the identity of a selected child · Reproduced

[Normalization](client/src/validation/character.ts#L44) creates a random clientId when absent, even for persisted rows. Parsing the same saved location twice produced equal database IDs and different clientIds. [The editor](client/src/components/SheetSectionEditorModal.tsx#L40) selects, replaces and removes by clientId. [SessionGame](client/src/pages/SessionGame.tsx#L48) refetches the player on multiple turn events. After a refetch the selected key may match nothing and the editor can submit an unchanged collection and close.

Use stable keys derived from collection and persisted ID. Generate local keys only for unsaved rows. Detect a vanished selection and retain the draft with an explicit conflict. Render the editor, select an item, rerender with a newly decoded response, edit and remove it. Repeat for locations and for a concurrently deleted row.

### 8. Permissive draft normalization hides incomplete API responses · Reproduced

[infoRecord](client/src/validation/character.ts#L272) checks fields only when present. [characterResponse](client/src/validation/character.ts#L323) then uses the draft normalizer. Passing `{ player: {} }` to saveResponse succeeded with ID `0`. [The next save](client/src/hooks/characterResource.ts#L54) treats that ID as a create. Missing collections also become empty arrays. No malformed response was observed from the normal server path.

Separate lenient legacy draft migration, roster summaries, full detail, mutation results and partial generation. Require a persisted ID, expected kind, fields and collections for full responses before updating caches. Test missing IDs, missing inventory, malformed death saves, partial generation and an older local draft. Use explicitly selected response columns in [publicInfo](server/services/infoData.js#L24) and [publicChild](server/services/characterChildren.js#L8) to keep future database columns out of responses.

### 9. Write contracts need distinct IDs and clear create semantics · Reproduced and observed

The update schema accepted two skills with the same persisted ID. [Ownership checking](server/services/characterChildren.js#L40) tests membership, then each occurrence updates the same row. [The generic ID contract](server/validation/schemas.js#L33) also accepts arbitrary nonempty strings for character paths. PUT with ID 0 reaches the create branch in saveInfo. Other malformed IDs may reach UUID database filters.

Separate POST and PUT intent at route registration. Validate character UUIDs and child IDs according to the actual tables. Reject duplicate persisted IDs per collection before writing, while allowing multiple new entries. Test duplicate IDs, PUT 0, wrong formats and owner mismatches. Audit older fixtures and the prerequisite schema before tightening identifier formats.

### 10. Generation can produce a result the form rejects · Reproduced

A level 4 Fighter with STR 19, DEX 18 and four scores of 10 passed [validChar](client/src/validation/validChar.ts#L11). [statsGenerationPayload](client/src/validation/character.ts#L226) requested one bonus. [validateGeneratedStats](server/services/aiResponse.js#L104) accepted increasing DEX to 19. The form then rejected the result because two points were above 18. This probe used local functions, no provider. The stats stage can run when maximum HP is unset.

Specify whether bonuses are new allocations or the remaining allowance. Enforce the final excess-over-18 invariant, score caps and multiclass requirements on completed generation before replacing the draft. Include tests for partially spent bonuses and level thresholds. Distinguish form-only house rules from mandatory API invariants in [GAME_RULES.md](GAME_RULES.md). The write schema currently enforces per-score bounds, HP ordering and slot capacity, without every form rule.

[The generation workflow](client/src/services/generate.ts#L140) also treats empty effects as missing although [the prompt](server/controllers/generation.js#L40) permits zero effects. Physical description alone does not trigger background generation. Model intentionally empty values separately from missing values and verify repeated generation preserves user intent. Remove the always-false usedFallback result if no consumer needs it.

### 11. Creation has overlapping async operations and multiple reset paths · Observed

[Create.tsx](client/src/pages/Create.tsx#L62) spans 982 lines with 1,605 lines of [CSS](client/src/pages/Create.css). It owns draft hydration, serialization, portrait URLs, copy requests, rolls, item and location edits, generation, save and rendering. Copy-by-ID awaits a read then replaces the whole draft. Reset and save controls at lines 962–964 omit lookupLoading. A delayed copy can replace a newer reset or edit. The autosave effect and explicit save/copy handlers also write local storage separately.

First add a deferred lookup test followed by reset, edit and a second lookup. Invalidate superseded operations with a draft generation counter or cancellation. Give one hook ownership of object URL cleanup and one adapter ownership of draft persistence, including quota errors. Extract the item and location fields shared with the in-play editor, then section components. Keep the reducer responsible for pure transitions and local form state near its controls. Preserve unsaved edits when switching sections and restore focus on closing a dialog.

### 12. Portrait uploads have no complete lifecycle · Observed

[Upload](server/controllers/profile.js#L62) creates a random storage path before [the sheet request](client/src/hooks/characterResource.ts#L54). A failed sheet request, a replacement or a deletion can leave an unreferenced object. [Signing](server/services/images.js#L8) uses 1,800-second URLs while [README](README.md#L17) describes public URLs. Actual hosted bucket policy was not inspected.

Document the intended access model and treat the path as durable identity. Track staged uploads and reclaim only confirmed unreferenced objects after a grace period. Check both sheet kinds and copied references before any deletion. Test failed save, retry, shared path, replacement and expired URL refresh. Keep profile portraits on their separate fixed-path lifecycle.

## P2 · Sessions, database and operations

### 13. Historical SQL names obscure the active command path · Observed

For a normal non-spell damage command the installed path can cross all six definitions below. Migration numbers identify the definitions whose names later changed.

| Current function | Definition | Responsibility |
|---|---|---|
| public.session_encounter | [240003](supabase/migrations/202612240003_session_terrain.sql#L110) | Terrain, travel, pickup and path checks |
| game_sessions.before_terrain | [240002](supabase/migrations/202612240002_death_save_turns.sql#L20) | Downed targets, NPC turns and save progression |
| game_sessions.before_initiative | [270001](supabase/migrations/202612270001_biomes_and_spells.sql#L83) | Reach, attack profile and spell spending |
| game_sessions.before_combat_rules | [180004](supabase/migrations/202612180004_encounter_npc_sheets.sql#L13) | NPC import, disposition and healing |
| game_sessions.resolve_turn_command | [180003](supabase/migrations/202612180003_turn_resources_and_icons.sql#L50) | Movement and action budgets |
| game_sessions.session_encounter | [150001](supabase/migrations/202612150001_encounters.sql#L63) | Base turn and damage changes |

A player spell skips intermediate dispatch after a trigger charges its action. The read path also layers authorized roster, encounter, DM-only fields, save counts and terrain. Flattening blindly could double-charge spells or change viewer visibility.

Keep migrations immutable. Before a forward-only change, build a command matrix for DM, player and nonmember across exploration, waiting, active, downed and exhausted states. Assert resulting rows, turn token, action budget, revision, viewer-specific fields and rejected-command rollback. Then introduce descriptive helpers behind the existing public signatures, one command family at a time. Preserve role grants and search paths.

### 14. Redis caches a roster the current UI does not consume · Observed, benefit unmeasured

[Session reads](server/services/sessions.js#L45) await Redis, always call Postgres for authorization and snapshot data, then may write Redis. [The cache](server/services/sessionCache.js#L4) holds only revision and characterIds. The client declares characterIds in [socket.ts](client/src/socket.ts#L41) but has no other reference under src. It uses encounter.players. Movement and other encounter changes also invalidate the shared revision.

Measure cache hit rate, response bytes and latency with Redis enabled and disabled. Check other API consumers first. If compatible, derive the ordered ID list from authorized encounter players or retire that field in a versioned contract. Remove the roster cache only after measuring. Never share DM-specific snapshots across viewers.

### 15. Refresh work scales with viewers and turn events · Observed

[sessionSockets](server/services/sessionSockets.js#L27) serializes refreshes per watcher and rechecks each viewer every ten seconds when live or five seconds otherwise. [The client store](client/src/stores/sessionStore.ts#L47) polls REST when disconnected. These are distinct fallback modes. A snapshot error stops the server watcher, including transient errors. The connected client then relies on manual retry. [SessionGame](client/src/pages/SessionGame.tsx#L48) refetches the full player on token and action changes even when another creature acted. [loadChildren](server/services/characterChildren.js#L89) reads three collections in sequence.

Instrument snapshot RPCs and sheet reads per turn at multiple party sizes. Reuse a per-sheet version for targeted invalidation, retain immediate refresh for pickups and slot use, and bound retries for temporary failures. Keep 403 and 404 terminal. Test reconnect, missed broadcasts, token rotation, delayed REST results and access removal. Preserve the existing serialized refresh and abort behavior.

### 16. Request budgets and deployment topology differ · Configuration observation

[Compose](compose.yaml) defaults to three backend replicas. [Nginx](client/nginx/default.conf#L26) forwards client addresses. [Express](server/server.js#L24) uses a default IP limiter with no explicit proxy trust setting, and [account limiters](server/security.js#L11) have no shared store. Behind this proxy, legitimate users may share a proxy IP budget while account limits are counted separately per process.

Document the intended scope of each limit. Test two distinct clients and one account across replicas in an isolated Compose environment. Configure trust only for the verified ingress path. If account quotas must be global, enforce them at a shared boundary with defined unavailable-service behavior. Measure 429 rates and preserve direct local development. No live traffic test was performed.

### 17. Schema setup and runtime assumptions need an executable baseline · Observed

[README](README.md#L17) requires existing tables. [Migration tests](server/tests/migration.test.js) mostly inspect text. The [session suite](server/tests/sessionRoutes.test.js#L24) builds simplified tables, mocks Realtime and manually enumerates 13 migrations. It skips [the access migration](supabase/migrations/202612240001_restrict_app_access.sql), which explicitly grants profile SELECT while [username setup](server/controllers/profile.js#L17) also inserts and updates. Pre-existing grants may already supply those rights. This is a verification gap, not a confirmed production failure.

Add a sanitized fixture matching the required starting schema, run the ordered migration chain locally and test effective permissions for profile setup, owner-scoped CRUD and session commands. Assert each new migration is covered or explicitly excluded with a reason. Keep the fast session fixture for focused tests.

## P2–P3 · Testability, delivery and cleanup

### 18. Tests pin source text and obstruct extraction

[ui_contract.test.ts](client/tests/ui_contract.test.ts#L5) has 32 test declarations and 226 literal toContain calls, including negative assertions. It checks variable declarations, class strings and JSX formatting. [Rules tests](server/tests/rules.test.js#L8) compare intentional copies and search SQL source. A matching string can survive in inactive code.

Replace assertions incrementally with rendered interactions using the existing Testing Library setup. Start with the selection/refetch regression, lookup/reset, generation failure, attack and keyboard dismissal. Use browser layout checks for overflow, focus visibility and reduced motion. Execute attack profiles against the migrated function for every attack, allowed class, wrong class and slot combination. Retain inexpensive copy parity checks while Docker build contexts are independent.

### 19. Eager route loading and roster reads increase initial work

[App](client/src/App.tsx#L1) imports route components eagerly. The build produced one 758.74 kB minified JavaScript chunk, 228.57 kB gzip, and 95.70 kB CSS, 17.54 kB gzip. Try lazy loading creation, play and session pages with accessible loading and retry states. Keep login and callback behavior stable. Compare cold login bytes, first navigation time and style ordering after splitting. A bundle warning alone does not prove poor user experience.

[listInfo](server/controllers/characters.js#L111) selects all parent columns, signs portraits and returns the full list. Define summaries from actual card, lobby and target-picker needs. Fetch full sheets only for detail/edit. Avoid seeding a complete roster from one newly saved entry when the list was never fetched. Measure list bytes and query counts before adding pagination.

### 20. Consolidate rules at the right boundary

Keep the existing generic character resource, shared server route registration, server-generated rolls and separate session authorization. The two copies of attack profiles and spell allocation support independent builds. Avoid a workspace packaging migration solely to remove those copies. Start with parity fixtures for equipment compatibility, class normalization, movement corners, slot progression and generated ability budgets. Separate draft repair, response parsing and wire serialization in [character.ts](client/src/validation/character.ts). Move domain types and pure rules out of the components folder as consumers change.

For low-risk housekeeping, fix the root package's intentionally failing test placeholder or document subproject commands prominently. Align the server package main entry with its actual startup or remove it if unused. Confirm references before dropping empty styles and starter assets. Keep dynamically generated CSS classes.

## Original validation and release criteria

| Working directory | Command | Outcome |
|---|---|---|
| client | `npm run lint` | Passed |
| client | `npm test` | 150 passed in 22 files |
| client | `npm run test:types` | Passed |
| client | `npm run build` | Passed with chunk warning above |
| server | `npm test` | 153 passed in 23 files |

Commands used npm.cmd on Windows with installed dependencies, Node 26.4.0 and npm 12.0.1. Both packages specify Node 24 and npm 11.6.2. Repeat on the declared versions before treating this as release validation. No container builds, hosted services, live provider calls, two-browser play, real multi-connection database tests or dependency advisory review were performed. No application, migration, CI or deployment changes were made.

For the first implementation review, require a failing regression test before each fix, proof of rollback on the last child write, proof of conflict handling on a stale revision and a clean account-transition test. Track request counts, transferred bytes and turn latency separately. Avoid combining schema changes, editor extraction and bundle splitting in a single review.
