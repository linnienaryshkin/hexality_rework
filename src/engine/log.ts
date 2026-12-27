import type { Hex } from "./hex";
import type { ActorId, AimedId, BoardPiece, Cell, LogAction, Write } from "./model";

export type { AimedId, LogAction, LogEntry, Write } from "./model";

export const act = (id: AimedId, from: Hex, to: Hex, to2?: Hex): LogAction => ({
  id,
  from,
  to,
  ...(to2 ? { to2 } : {}),
});

export const endTurn = (): LogAction => ({ id: "endTurn" });
export const resign = (): LogAction => ({ id: "resign" });
export const timeout = (actor: ActorId): LogAction => ({ id: "timeout", actor });
export const cellSpawn = (cell: Cell): LogAction => ({ id: "cellSpawn", cell });
export const pieceSpawn = (piece: BoardPiece): LogAction => ({ id: "pieceSpawn", piece });
export const gameStart = (): LogAction => ({ id: "gameStart" });
export const jump = (pieceId: string, from: Hex, to: Hex): LogAction => ({
  id: "jump",
  pieceId,
  from,
  to,
});
export const manaCollect = (pieceId: string, actor: ActorId): LogAction => ({
  id: "manaCollect",
  pieceId,
  actor,
});
export const gameEnd = (winner: ActorId | null, comment: string): LogAction => ({
  id: "gameEnd",
  winner,
  comment,
});

export const asWrite = (by: ActorId, action: LogAction): Write => ({ by, action });
