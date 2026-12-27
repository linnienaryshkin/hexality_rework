import { Injectable, OnModuleDestroy } from "@nestjs/common";
import type { GameId } from "../../api/games";

export type TimeoutHandler = (gameId: GameId, expectedDeadline: number) => Promise<void> | void;

/** Schedules per-game turn deadline timers and triggers the timeout handler when due. */
@Injectable()
export class ClockService implements OnModuleDestroy {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private handler: TimeoutHandler | null = null;

  setHandler(handler: TimeoutHandler): void {
    this.handler = handler;
  }

  schedule(gameId: GameId, deadline: number | null): void {
    this.cancel(gameId);
    if (deadline === null) return;

    const delay = Math.max(0, deadline - Date.now());
    const timer = setTimeout(() => {
      this.timers.delete(gameId);
      if (this.handler) {
        void this.handler(gameId, deadline);
      }
    }, delay);

    if (typeof timer.unref === "function") {
      timer.unref();
    }
    this.timers.set(gameId, timer);
  }

  cancel(gameId: GameId): void {
    const existing = this.timers.get(gameId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(gameId);
    }
  }

  onModuleDestroy(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }
}
