# Solution Architecture Document (SAD)

Learn [Game Design Document](./GAMEDESIGN.md) first, architecture is following game design meaning.

## Application Architecture

> Application describes how application designed, different responsibility layers, and how behaves as a whole.

```mermaid
flowchart LR
  web["WEB client (TODO)"]
  ai["AI (TODO)"]
  subgraph server["Server"]
    api["API"]
    engine["Engine"]
  end
  contracts["Contracts (zod)"]

  web -- "REST + SSE" --> api
  ai -. "acts as an Actor" .-> api
  api -- "validate, write" --> engine
  web -. "fold diffs, preview" .-> engine
  api --- contracts
  web --- contracts
```

| Block | Owns | Knows nothing about |
| ----- | ---- | ------------------- |
| Engine | Game rules, BOARD, LOG entries | HTTP, users, storage, DOM |
| API | GAMEs, USERs, auth, the clock, storage, streaming | Game rules |
| Contracts | Wire schemas shared by API and clients | Runtime |

The Engine is a pure library used on both sides: the API runs it to write, clients run it to read and preview.

### Domain Model

```mermaid
erDiagram
  USER ||--o{ GAME : creates
  GAME ||--|| LOG : contains
  GAME ||--|| BOARD : "caches latest"
  GAME ||--o{ ACTOR_USER : maps
  ACTOR_USER }o--|| USER : "controlled by"
  LOG ||--|{ LOG_ENTRY : "ordered by offset"
  LOG_ENTRY ||--|| ACTION : records
  LOG_ENTRY ||--o{ DIFF_OP : produced
  BOARD ||--|{ HEX : has
  BOARD ||--o{ PIECE : has
  BOARD ||--|{ ACTOR : has
  ACTOR ||--o{ PIECE : owns
```

| Entity | Level | Meaning |
| ------ | ----- | ------- |
| GAME | API | Created by a USER. Holds config, actor→user mapping, the LOG and the latest BOARD. |
| LOG | Engine | Append-only entries, gap-free `offset` is the only order. |
| LOG_ENTRY | Engine | `{ offset, at, by: Actor, action, diff }`. Empty diff = changed nothing. |
| BOARD | Engine | Virtual: fold of diffs `log[0..offset)`. Only HEXes, PIECEs, ACTORs + turn/phase. |
| ACTOR | Engine | Who acts on the BOARD. `0` = system (the game itself), `1`/`2` = players. |
| USER | API | An account. Bound to an ACTOR per GAME; can be swapped mid-game. |

USERs never appear on the BOARD; ACTORs never appear in auth.

### Engine

```mermaid
flowchart LR
  board0["BOARD @ n"] --> rules{"rules(action)"}
  action["ACTION by Actor"] --> rules
  rules -- "illegal" --> reject["rejected, nothing written"]
  rules -- "ok" --> entry["LOG_ENTRY n: action + diff"]
  entry --> follow["follow-ups by system actor"]
  follow --> rules
  entry --> fold["apply(diff)"]
  board0 --> fold
  fold --> board1["BOARD @ n+1"]
```

- **Write path** (rules): BOARD + ACTION → diff + follow-up ACTIONs (trampoline jump, pickup collect, game end). Follow-ups are written by the system actor, FIFO, bounded per input.
- **Read path** (fold): BOARD + diff → BOARD. No rules involved, so any LOG stays readable after rule changes.
- **Invariant**: `fold(EMPTY_BOARD, log[0..n)) = BOARD @ n`.
- Pure and deterministic given its input; randomness (armies, pickup hex) is decided at write time and lands in the LOG.

#### Game lifecycle

```mermaid
stateDiagram-v2
  [*] --> setup: GAME created
  setup --> playing: gameStart
  playing --> playing: action / endTurn / timeout
  playing --> ended: gameEnd (crown, regicide, annihilation, resign, forfeit)
  ended --> [*]
```

- `setup`: system actor writes the map (hexes) and armies (pieces). No player input.
- `playing`: only the actor on turn may act; `turnDeadline` bounds the turn.
- `ended`: read-only. `winner` and `phaseComment` say who and why.

### API

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant E as Engine
  participant S as Storage

  C->>A: GET /games/{id}/log (SSE, Last-Event-ID)
  A->>S: entries from offset
  A-->>C: entry, entry, ... (stream stays open)

  C->>A: POST /games/{id}/log/action (If-Match: offset)
  A->>A: auth USER → ACTOR
  A->>E: BOARD @ offset + ACTION
  E-->>A: entries + diffs | illegal
  A->>S: append entries, update BOARD
  A-->>C: 204 (Log-Offset) | 409 stale | 422 illegal
  A-->>C: new entries on every open stream
```

- **One read, one write** per GAME: SSE stream of the LOG, POST of one ACTION. The writer receives its own entries via the stream like everyone else.
- **Optimistic concurrency**: `If-Match` is the offset the client acted on; behind → `409`, nothing written.
- **Rejected input is never logged** (`422`), so the LOG holds only accepted actions and their consequences.
- **Writes are serialized per GAME** to keep offsets gap-free.
- **The clock** belongs to the API: when `turnDeadline` passes, it writes `timeout` as the system actor.
- **Auth**: OAuth (Google, GitHub), session cookie (works with `EventSource`).

```mermaid
flowchart LR
  subgraph game["/games"]
    g1["GET / POST /games"]
    g2["GET / DELETE /games/{id}"]
    l1["GET /games/{id}/log (SSE | JSON)"]
    l2["POST /games/{id}/log/action"]
  end
  subgraph inv["/invites"]
    i1["GET /invites/{code}"]
    i2["POST /invites/{code}/accept"]
  end
  subgraph acc["/auth, /me"]
    a1["OAuth start / callback / logout"]
    a2["GET / PATCH /me"]
  end
  i2 -- "fills free ACTOR, starts setup" --> l1
```

- GAME creation assigns the creator a random ACTOR; the other is taken via invite. When every ACTOR has a USER, the system actor writes the setup.
- Contracts live in `src/api` (zod), shared by server and clients.

### AI

> TODO. Plays as an ACTOR through the same write path as a USER.

### WEB UI

> TODO. Reads the LOG stream, folds diffs into a BOARD, uses the Engine only to preview legal actions.

## Non-Abstraction Architecture

> Non-Abstraction describes solution from machine/containers perspective, how exactly application move and store data within. This is description of the potentially deployed solution.

```mermaid
flowchart LR
  browser["Browser (static WEB)"] -- "HTTPS: REST + SSE" --> server["Server (NestJS, single instance)"]
  server --> mem[("In-memory store: GAMEs, LOGs, BOARDs")]
  mem -. "later" .-> db[("Persistent store (TBD)")]
```

- Single NestJS instance; per-GAME write serialization and SSE fan-out are in-process.
- Storage is in-memory for now behind a storage interface; the persistent store is TBD. A LOG is append-only, the BOARD is a cache recomputable from it.
- Scaling past one instance needs a shared store and a cross-instance stream bus (TBD).
