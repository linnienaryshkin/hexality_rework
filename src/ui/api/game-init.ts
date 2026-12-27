/**
 * Game initialization: load a game by ID and connect to its SSE stream.
 * Exported by apiStore.ts to avoid circular dependencies.
 */

export { initializeGame, loadGameFromInvite } from "../stores/apiStore";
