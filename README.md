# ⚔ [Hexality Rework](https://github.com/linnienaryshkin/hexality_rework)

A turn-based hex strategy game. Rescue your captured king or destroy all enemy pieces.

**[Play →](https://hexality.linnienaryshkin.net/)**

Currently, in development. See [Game Design Document](docs/GAMEDESIGN.md) for vision and gameplay mechanics.

## Dev

Requires Node 24 ([nvm](https://github.com/nvm-sh/nvm) recommended).

```bash
nvm use
npm ci
npm run dev            # Start UI (localhost:5173) and API (localhost:3000)
npm run ui:dev         # Start only the UI
npm run api:dev        # Start only the API
npm run build          # Build UI and API
npm run ui:build       # Build UI only
npm run api:build      # Build API only
npm run ui:preview     # Preview the built UI
npm run api:start      # Start the built API
npm run typecheck      # Type-check all TypeScript
npm run lint           # Lint src/
npm test               # Run tests once
npm run test:watch     # Watch tests during development
npm run check          # Type-check, lint, and run tests
```
