# Codebase audit

Reviewed December 18, 2026

## Scope and method

The inventory covered the client, server, tests, 15 SQL migrations, dependency manifests, deployment configuration, and repository documentation. The implementation review focused on repeated behavior in character editing, validation, authentication, and session updates.

The final duplicate scan covered 89 non-test JavaScript, TypeScript, JSX, TSX, and CSS files under the client and server. It trimmed each line, skipped lines with four or fewer characters, and compared sliding windows of seven remaining lines, including within each file. No exact matches remained. Shorter matches were reviewed for repeated behavior. Different implementations can still produce the same result, so this scan cannot establish that all semantic duplication is gone.

## Where to make changes

| Responsibility | Primary implementation |
| --- | --- |
| Browser API and sign-out cleanup | `client/src/api.ts` and `client/src/supabaseClient.ts` |
| Player and NPC requests, drafts, and cache updates | `client/src/hooks/characterResource.ts` and `useSaveCharacter.ts` |
| Shared roster cards and selected sheet states | `client/src/components/CharacterCard.tsx` and `CharacterPlayView.tsx` |
| Session map, tokens, encounter and party panels | `client/src/session/` |
| Generation and validation | `client/src/services/generate.ts` and `client/src/validation/` |
| Character, generation, profile, and session endpoints | `server/controllers/` with route registration in `server/routes.js` |
| Location, inventory, and skill synchronization | `server/services/characterChildren.js` |
| Realtime updates and fallback polling | `server/services/sessionSockets.js` |

## Behavior and boundaries

- Character validation now counts only the six abilities. It recognizes title-case multiclass names and applies the 20-point ceiling. Generation and validation use the same bonus thresholds at levels 4, 8, 12, 16, and 19. With no recognized class, rolling retains its six-sided fallback and validation allows up to a twelve-sided hit die.
- Session viewers use one server polling schedule. A live feed still gets a ten-second access check in case an external deletion misses the broadcast. An unavailable feed gets five-second snapshots. Manual retries and immediate refreshes after offline commands remain available.
- Client validation provides feedback. The API independently checks untrusted input and ownership. HTTP and socket authentication use different transport and error handling. Standalone sheet actions and encounter commands enforce different permission and turn rules.
- Later migrations replace earlier versions of `public.session_encounter` and `public.read_game_session`. The historical definitions are needed for ordered upgrades. No migration or hosted data was changed during this audit.
- Styles for health states, equipment slots, dice, and effect types use dynamically constructed class names. They were retained when literal searches did not find references.

## Verification and remaining risks

Client lint, 105 client tests, the production build, 98 server tests, and `git diff --check` passed. Vite reported a JavaScript chunk above 500 kB. Live two-browser play and hosted database behavior were outside the automated checks.

Saving an existing sheet still involves multiple database calls. A failure after an earlier write can leave a partially updated sheet. A future transactional database function could address that risk. The shared synchronization code retains owner filters and checks submitted IDs before writes.
