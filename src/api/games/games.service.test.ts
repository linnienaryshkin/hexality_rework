import { describe, expect, it } from "vitest";
import { UserId, type PublicUser } from "@api";
import { PLAYER_ACTORS } from "@engine";
import { InMemoryGameStore } from "../storage/memory.game.store";
import { ClockService } from "./clock.service";
import { EventsService, type InviteAcceptedEvent } from "./events.service";
import { GamesService } from "./games.service";

const alice: PublicUser = { id: UserId.parse("alice"), displayName: "Alice", avatarUrl: null };
const bob: PublicUser = { id: UserId.parse("bob"), displayName: "Bob", avatarUrl: null };

function createService() {
  const store = new InMemoryGameStore();
  const clock = new ClockService();
  const events = new EventsService();
  const service = new GamesService(store, clock, events);
  return { store, clock, events, service };
}

describe("GamesService lifecycle & invites", () => {
  it("starts local play when both player actors are assigned to self", async () => {
    const { store, clock, service } = createService();
    await service.onModuleInit();

    const game = await service.createGame(alice, {
      config: {},
      players: { "1": "self", "2": "self" },
    });

    expect(game.status).toBe("active");
    expect(game.inviteCode).toBeNull();
    expect(game.actors["1"]).toEqual(alice);
    expect(game.actors["2"]).toEqual(alice);
    expect(game.board.phase).toBe("playing");
    expect(game.board.offset).toBeGreaterThan(0);
    expect((await store.get(game.id))?.log.length).toBe(game.board.offset);

    clock.onModuleDestroy();
    service.onModuleDestroy();
  });

  it("assigns a specific actor to the invite, emits inviteAccepted, and starts via handler", async () => {
    const { store, clock, events, service } = createService();
    await service.onModuleInit();

    const received: InviteAcceptedEvent[] = [];
    events.onInviteAccepted((ev) => {
      received.push(ev);
    });

    const created = await service.createGame(alice, { config: {} });
    expect(created.status).toBe("waiting");
    expect(created.inviteCode).toBeTruthy();

    const preview = await service.getInvite(created.inviteCode!);
    expect(PLAYER_ACTORS).toContain(preview.actor);
    expect(created.actors[preview.actor]).toBeNull();

    const accepted = await service.acceptInvite(bob, created.inviteCode!);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      gameId: created.id,
      actor: preview.actor,
      user: bob,
      code: created.inviteCode,
    });

    expect(accepted.status).toBe("active");
    expect(accepted.actors[preview.actor]).toEqual(bob);
    expect(accepted.inviteCode).toBeNull();
    expect(accepted.board.phase).toBe("playing");
    expect(accepted.board.offset).toBeGreaterThan(0);

    const stored = await store.get(created.id);
    expect(stored?.status).toBe("active");
    expect(stored?.log.length).toBe(accepted.board.offset);

    await expect(service.acceptInvite(bob, created.inviteCode!)).rejects.toMatchObject({
      code: "invite_unavailable",
    });

    clock.onModuleDestroy();
    service.onModuleDestroy();
  });

  it("acceptInvite alone does not write setup entries when no start handler is registered", async () => {
    const { store, events, service } = createService();
    const emitted: InviteAcceptedEvent[] = [];
    events.onInviteAccepted((ev) => {
      emitted.push(ev);
    });

    const created = await service.createGame(alice, { config: {} });
    const preview = await service.getInvite(created.inviteCode!);
    const afterAccept = await service.acceptInvite(bob, created.inviteCode!);

    expect(emitted).toHaveLength(1);
    expect(afterAccept.status).toBe("waiting");
    expect(afterAccept.actors[preview.actor]).toEqual(bob);
    expect(afterAccept.board.phase).toBe("setup");
    expect(afterAccept.board.offset).toBe(0);

    const stored = await store.get(created.id);
    expect(stored?.log).toEqual([]);
  });

  it("soft-deletes a waiting game by setting status to cancelled and invalidating invite", async () => {
    const { store, clock, service } = createService();
    await service.onModuleInit();

    const created = await service.createGame(alice, { config: {} });
    const code = created.inviteCode!;

    await service.deleteGame(alice, created.id);

    const fetched = await service.getGame(alice, created.id);
    expect(fetched.status).toBe("cancelled");
    expect(fetched.inviteCode).toBeNull();

    const stored = await store.get(created.id);
    expect(stored).not.toBeNull();
    expect(stored?.status).toBe("cancelled");

    await expect(service.getInvite(code)).rejects.toMatchObject({ code: "not_found" });
    await expect(service.acceptInvite(bob, code)).rejects.toMatchObject({
      code: "invite_unavailable",
    });

    clock.onModuleDestroy();
    service.onModuleDestroy();
  });
});
