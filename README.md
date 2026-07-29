# ⚔ [Hexality Rework](https://github.com/linnienaryshkin/hexality_rework)

A turn-based hex strategy game. Rescue your captured king or destroy all enemy pieces.

**[Play →](https://linnienaryshkin.github.io/hexality_rework/)**

## Pieces

| | Piece | Move | Attack | Cost |
| --- | --- | --- | --- | --- |
| ⚔️ | Pawn | 1 hex | Adjacent | 1 / 1 |
| 🐴 | Scout | 3 hexes | — | 1 |
| 🏹 | Warden | 1 hex | Range 2 | 2 / 2 |
| 👑 | King | 1 hex | — | 3 |

Using the same piece multiple times in a turn costs ×2, ×3… Turn ends automatically 3s after mana runs out.

## Dev

Requires Node 24 ([nvm](https://github.com/nvm-sh/nvm) recommended).

```bash
nvm use
npm install
npm run dev    # localhost:5173
npm test
npm run build
```
