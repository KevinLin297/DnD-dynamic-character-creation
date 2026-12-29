# D&D character creator

A web app for building player characters and NPCs, managing their sheets and sharing character information during game sessions.

Use [Game rules](GAME_RULES.md) as the implementation reference for character generation, stats, movement, attacks and spells.

## What you can do

- Create, edit and delete characters in separate player and NPC lists. Add portraits, backgrounds, classes, ability scores, skills, locations and inventory.
- Request background text or stat suggestions from Gemini. Track equipment, hit points, statuses and spell slots during play.
- Create or join a session and view roster updates. The server receives Supabase Realtime broadcasts and sends refreshed snapshots to authorized viewers over Socket.IO.

## Local setup

Use Node.js 24 and npm 11.6.2. You also need a compatible Supabase project and a Gemini API key. The server initializes the Gemini client at startup.

**Database prerequisite.** The [first migration](supabase/migrations/202609190001_split_players_and_npcs.sql) expects existing `characters` and `locations` tables. The migrations alone cannot initialize an empty database. Back up a compatible database and apply pending [migrations](supabase/migrations) in order. Check that Auth, profiles and Realtime are configured. Configure the `char_images` Storage bucket as private. The API issues signed URLs valid for 30 minutes.

1. Copy [client/.env.example](client/.env.example) to `client/.env`. Set the API origin to `http://localhost:3001` and provide the Supabase URL and publishable key.
2. Copy [server/.env.example](server/.env.example) to `server/.env`. Set the matching Supabase URL, server secret and Gemini key. Set `REDIS_URL` for shared request limits across replicas. Keep secrets out of browser variables and version control.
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

## Hosted session connections

Set `TRUSTED_ORIGINS` in the backend environment (for Compose, `server/.env`) to the exact browser origins, including scheme and any nonstandard port, separated by commas. For production use `TRUSTED_ORIGINS=https://dnd-creator.me` on every replica. An explicit list replaces the defaults of `https://dnd-creator.me`, `http://localhost:5173` and `http://localhost`. The REST API and Socket.IO share this list.

For a same-origin deployment leave `VITE_API_URL` empty. For separate hosts, build the client with the HTTPS API origin, without an `/api` suffix. Forward both `/api/` and `/socket.io/` to the backend. The supplied Nginx configuration handles both. Any proxy in front of it must also pass the HTTP/1.1 Upgrade and Connection headers and allow long-lived connections.

Open a game session and check the browser Network panel for a WebSocket upgrade at `/socket.io/?EIO=4&transport=websocket`. A successful upgrade returns 101. For 400 or 403 check the backend origin warning. For 200 with HTML or 404 check proxy routing. If the upgrade succeeds but authentication fails, check the Supabase project and session. While disconnected the client requests an authenticated session snapshot every five seconds. This fallback still requires a working API and an allowed origin.

## Sheet storage and request limits

Coordinate the client and server upgrade with all four migrations from 2026-12-28. Apply them in filename order before starting the updated API. The [database tests](server/tests/sheetDatabase.test.js) apply the full chain against a disposable legacy schema and stub Auth and Realtime locally.

- Full saves and section edits use one database transaction. Sheet writes and background generation accept up to 2 MiB of JSON. Create requests reuse a draft UUID. Reusing it with changed content returns HTTP 409.
- Updates require the latest `sheet_revision`. After a conflict, reopen the current sheet or use **Keep as new draft** in the creation form. Copying clears equipment assignments. Older browser drafts without a revision also support this recovery path.
- A new character portrait upload triggers cleanup of up to 20 eligible paths for that owner. Unattached uploads and detached images have a 24-hour grace period. Cleanup checks both sheet tables and excludes profile portraits. Failed removals become eligible again after an hour. Inactive accounts can retain unreferenced files longer.
- Per minute, the API allows 600 requests per IP and 240 per authenticated account. Additional per-account limits cover uploads and username changes (12 each), generation and session joins (10 each), and image refreshes (30). Without Redis or while it is unavailable, each process enforces its own counters. Session reads go to PostgreSQL.
- Leave `TRUSTED_PROXY` unset for direct connections. Behind a proxy, configure only verified ingress addresses or CIDRs and ensure the proxy sets the client address correctly. Otherwise callers behind that proxy can share one IP budget.

## Google sign-in

1. Create a Google web OAuth client. Register the Supabase callback URL shown in the [Google provider settings](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) as the authorized redirect URI in Google Cloud.
2. Enable Google in Supabase Auth and enter the Google client ID and secret there. Keep the secret out of Vite and the repository.
3. In Supabase Auth URL Configuration, allow the exact app callback URL for each environment, such as `http://localhost:5173/auth/callback` for Vite. Use HTTPS for deployed origins. Email confirmation also uses this route. Open confirmation links in the browser that started signup so it can complete [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow).
4. Check that any existing profile creation trigger accepts Google accounts without a `username` metadata field. Test first login, cancellation and repeat login.

Settings saves the landing page and reduced-motion preference per account in the current browser.

## Code and checks

The React and TypeScript client uses reducers for editing and TanStack Query for server data. [Express routes](server/routes.js) handle authenticated requests under `/api` for players, NPCs, profiles, sessions and copying items or locations. The server validates requests and handles uploads.

Run `npm test` at the root to run both test suites after installing dependencies in each project.

| Directory | Checks |
| --- | --- |
| `client/` | `npm run lint`, `npm run test:types`, `npm test`, `npm run build` |
| `server/` | `npm test` |

## Possible improvements

- Add a baseline schema and sample records for a fresh Supabase project.
- Test session reconnection with two browsers, including membership changes during a disconnect.
- Preview generated changes field by field before applying them to a sheet.
