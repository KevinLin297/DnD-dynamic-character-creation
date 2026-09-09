# DnD Dynamic Character Creation

## Description
DnD Dynamic Character Creation is a full-stack web app for creating, generating, saving, editing, and managing Dungeons & Dragons characters.
The project will eventually incorporate a browser game style campaign with procedural events and characters.
The project combines manual character customization with AI-assisted generation for background and stat allocation, supports image upload for character portraits, and stores persistent data in Supabase.

The repository is organized as a monorepo with:
- A React + TypeScript + Vite client
- An Express server API

## Features
- Authentication-aware API requests via Supabase session tokens
- Character creation form with:
	- Core metadata (name, type, alignment, gender)
	- Ability scores, level, and HP
	- Background and appearance text
	- Classes, races, and titles lists
	- Multi-location relationship entries
- Reducer-based character state management in the client
- AI-assisted generation endpoints for:
	- Background details
	- Stat allocation support
	- Appearance generation endpoint scaffold
- Image upload pipeline to Supabase Storage
- Full character save/update flow with complete replacement of local cached character
- Character list page with TanStack Query for fetching, cache updates, and mutations
- Delete and edit flows with local storage and query cache synchronization

## Tech Stack
### Frontend
- React 19
- TypeScript
- Vite
- TanStack Query
- React Router
- Axios
- Supabase JS client

### Backend
- Node.js
- Express
- Multer (in-memory upload handling)
- Supabase JS client
- Google GenAI SDK

### Tooling and Testing
- ESLint
- Vitest

## Planned Features
- Route-level and field-level API validation (schema-based)
- Better API versioning and OpenAPI documentation
- Dedicated character detail view route/page
- Selective generation
- Rate-limiting via redis for Image generation
- possible campaign with dialogue 
- Dono-button
- Richer AI generation controls (tone, campaign style, constraints)
- Image regeneration and old image cleanup lifecycle
- Optimistic updates and toast notifications for key mutations
- Role or permission extensions for shared campaign data

## Setup Instructions
### 1. Prerequisites
- Node.js 24
- npm 9+
- A Supabase project (database + auth + storage)
- A Google GenAI API key

### 2. Clone and Install
From the repository root:

```bash
git clone <your-repo-url>
cd DnD-dynamic-character-creation

cd client
npm install

cd ../server
npm install
```

### 3. Configure Environment Variables
Create env files from the provided examples:

- [client/.env.example](client/.env.example) -> copy to `client/.env`
- [server/.env.example](server/.env.example) -> copy to `server/.env`

Fill in real values before running.

### 4. Run the Server
In one terminal:

```bash
cd server
npm run server
```

Server default URL:
- `http://localhost:3001`

### 5. Run the Client
In a second terminal:

```bash
cd client
npm run dev
```

Client default URL:
- `http://localhost:5173`

## Project Structure
```text
DnD-dynamic-character-creation/
	client/
		src/
			components/
			hooks/
			pages/
			reducers/
	server/
		auth/
		services/
		controllers.js
		routes.js
		server.js
```

## API Overview
Base path: `/api`

### Character Routes
- `GET /characters` -> List current user's characters
- `POST /characters` -> Create a character
- `PUT /characters/:charId` -> Update a character
- `DELETE /characters/:charId` -> Delete a character
- `GET /characters/:charId/locations` -> Fetch a character's locations

### Generation Routes
- `POST /characters/generation/background`
- `POST /characters/generation/stats`
- `POST /characters/generation/appearance`

### Image Route
- `POST /characters/images` -> Upload character image

## Available Scripts
### Client
- `npm run dev` -> Start Vite dev server
- `npm run build` -> Type-check and build production assets
- `npm run test` -> Run test suite once
- `npm run test:watch` -> Watch mode tests
- `npm run lint` -> Run ESLint

### Server
- `npm run server` -> Start Express server
- `npm run test` -> Run test suite once
- `npm run test:watch` -> Watch mode tests

## Testing and Validation
Suggested validation flow after changes:

```bash
cd client && npm run build
cd client && npm run test
cd ../server && npm run test
```

Pull requests and pushes to `main` run the same client checks, server tests, and
container builds automatically through GitHub Actions. CI uses non-production
placeholder values for the client build and does not require Supabase or Gemini
secrets.

## Troubleshooting
- If client requests fail with 401:
	- Ensure Supabase auth is configured and active
	- Re-authenticate and verify token-bearing requests
- If CORS errors occur:
	- Confirm server allows `http://localhost:5173`
- If image upload fails:
	- Verify Supabase storage bucket setup and access policies
- If generation fails:
	- Confirm `GEMINI_API_KEY` exists and is valid

## Security Notes
- Never commit real `.env` files
- Use least-privilege access where possible
- Keep service-role credentials server-side only

## Contributing
1. Create a feature branch.
2. Make scoped, tested changes.
3. Run build/tests locally.
4. Open a pull request with a concise summary.

## License
No license is currently declared in the root repository. Add one if you plan to distribute publicly.
