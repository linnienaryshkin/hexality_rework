import { Injectable } from "@nestjs/common";
import type { GameId } from "../../api/games";
import type { LogEvent } from "../../api/log";
import type { PublicUser } from "../../api/users";
import type { ActorId } from "../../engine/model";

export type LogEventListener = (event: LogEvent) => void;

export interface InviteAcceptedEvent {
  gameId: GameId;
  actor: ActorId;
  user: PublicUser;
  code: string;
}

export type InviteAcceptedListener = (event: InviteAcceptedEvent) => void | Promise<void>;

/** In-process pub/sub for per-game SSE events (`entry`, `game`) and internal domain events. */
@Injectable()
export class EventsService {
  private readonly listeners = new Map<string, Set<LogEventListener>>();
  private readonly inviteAcceptedListeners = new Set<InviteAcceptedListener>();

  emit(gameId: string, event: LogEvent): void {
    const set = this.listeners.get(gameId);
    if (!set) return;
    for (const listener of set) {
      listener(event);
    }
  }

  subscribe(gameId: string, listener: LogEventListener): () => void {
    let set = this.listeners.get(gameId);
    if (!set) {
      set = new Set();
      this.listeners.set(gameId, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(gameId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(gameId);
      }
    };
  }

  onInviteAccepted(listener: InviteAcceptedListener): () => void {
    this.inviteAcceptedListeners.add(listener);
    return () => {
      this.inviteAcceptedListeners.delete(listener);
    };
  }

  async emitInviteAccepted(event: InviteAcceptedEvent): Promise<void> {
    for (const listener of this.inviteAcceptedListeners) {
      await listener(event);
    }
  }
}
