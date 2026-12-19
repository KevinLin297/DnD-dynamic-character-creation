# D&D character creator

A web app for building player characters and NPCs, managing their sheets and sharing character information during game sessions.

Use [Game rules](GAME_RULES.md) as the implementation reference for character generation, stats, movement, attacks and spells.

## What you can do

- Create, edit and delete characters in separate player and NPC lists. Add portraits, backgrounds, classes, ability scores, skills, locations and inventory.
- Request background text or stat suggestions from Gemini. Track equipment, hit points, statuses and spell slots during play.
- Create or join a session and view roster updates. The server receives Supabase Realtime broadcasts and sends refreshed snapshots to authorized viewers over Socket.IO.

## Local setup

Use Node.js 24 and npm 11.6.2. You also need a compatible Supabase project and a Gemini API key. The server initializes the Gemini client at startup.

**Database prerequisite.** The [first migration](supabase/migrations/202609190001_split_players_and_npcs.sql) expects existing `characters` and `locations` tables. The migrations alone cannot initialize an empty database. Back up a compatible database and apply pending [migrations](supabase/migrations) in order. Check that Auth, profiles and Realtime are configured. Portraits use public URLs from the `char_images` Storage bucket.

1. Copy [client/.env.example](client/.env.example) to `client/.env`. Set the API origin to `http://localhost:3001` and provide the Supabase URL and publishable key.
2. Copy [server/.env.example](server/.env.example) to `server/.env`. Set the matching Supabase URL, server secret and Gemini key. Omit `REDIS_URL` unless using Redis for session roster caching. Keep secrets out of browser variables and version control.
3. Install dependencies and start the two processes from the repository root in separate terminals.

```sh
# Terminal 1
cd server
npm ci
npm run server
```

```sh
# Terminal 2
cd client
npm ci
npm run dev
```

Check [API health](http://localhost:3001/health), then open [the client](http://localhost:5173). The server allows this specific development origin. The health check only confirms that Express responds.

## Code and checks

The React and TypeScript client uses reducers for editing and TanStack Query for server data. [Express routes](server/routes.js) handle authenticated requests under `/api` for players, NPCs, profiles, sessions and copying items or locations. The server validates requests and handles uploads.

| Directory | Checks |
| --- | --- |
| `client/` | `npm run lint`, `npm run test:types`, `npm test`, `npm run build` |
| `server/` | `npm test` |

## Possible improvements

- Add a baseline schema and sample records for a fresh Supabase project.
- Test session reconnection with two browsers, including membership changes during a disconnect.
- Preview generated changes field by field before applying them to a sheet.
