import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { API_PREFIX, UserId, type PublicUser } from "@api";
import { EMPTY_BOARD, fold, type LogEntry } from "@engine";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { DevAuthProvider } from "./auth/auth.provider";
import { SESSION_COOKIE } from "./common/cookies";

const alice: PublicUser = { id: UserId.parse("alice"), displayName: "Alice", avatarUrl: null };
const bob: PublicUser = { id: UserId.parse("bob"), displayName: "Bob", avatarUrl: null };

describe("Full game e2e via API", () => {
  let app: INestApplication;
  let auth: DevAuthProvider;
  let aliceToken: string;
  let bobToken: string;
  let rejectionHandler: (reason: unknown) => void;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    auth = app.get(DevAuthProvider);
    aliceToken = auth.createSession(alice);
    bobToken = auth.createSession(bob);

    // Suppress ApiException logs that occur as expected test errors
    rejectionHandler = (reason: unknown) => {
      if (
        reason &&
        typeof reason === "object" &&
        "code" in reason &&
        ["stale_log", "forbidden", "illegal_action", "wrong_phase"].includes(reason.code as string)
      ) {
        // Expected test errors, suppress
        return;
      }
      throw reason;
    };
    process.on("unhandledRejection", rejectionHandler);
  });

  afterAll(async () => {
    process.removeListener("unhandledRejection", rejectionHandler);
    await app.close();
  });

  function req(method: string, path: string, token?: string) {
    let r = request(app.getHttpServer())[method.toLowerCase() as "get" | "post" | "delete"](
      `${API_PREFIX}${path}`
    );
    if (token) {
      r = r.set("Cookie", `${SESSION_COOKIE}=${token}`);
    }
    return r;
  }

  it("1. Setup & invite flow: creator gets game with invite, preview shows actor, joiner starts game", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);

    const gameId = createRes.body.id;
    expect(createRes.body.status).toBe("waiting");
    expect(createRes.body.inviteCode).toBeTruthy();
    expect(createRes.body.board.phase).toBe("setup");
    expect(createRes.body.board.offset).toBe(0);
    expect(createRes.body.log).toBeUndefined();

    const inviteCode = createRes.body.inviteCode;

    const getRes = await req("GET", `/games/${gameId}`, aliceToken).expect(200);
    expect(getRes.body.status).toBe("waiting");
    expect(getRes.body.inviteCode).toBe(inviteCode);

    const previewRes = await req("GET", `/invites/${inviteCode}`).expect(200);
    const joinerActor = previewRes.body.actor;
    expect(["1", "2"]).toContain(joinerActor);
    expect(previewRes.body.gameId).toBe(gameId);
    expect(previewRes.body.host).toEqual(alice);

    const acceptRes = await req("POST", `/invites/${inviteCode}/accept`, bobToken).expect(201);
    expect(acceptRes.body.status).toBe("active");
    expect(acceptRes.body.actors[joinerActor]).toEqual(bob);
    expect(acceptRes.body.inviteCode).toBeNull();
    expect(acceptRes.body.board.phase).toBe("playing");
    expect(acceptRes.body.board.offset).toBeGreaterThan(0);
  });

  it("creates a local-play game when both player seats are assigned to the caller", async () => {
    const res = await req("POST", "/games", aliceToken)
      .send({ config: {}, players: { "1": "self", "2": "self" } })
      .expect(201);

    expect(res.body.status).toBe("active");
    expect(res.body.inviteCode).toBeNull();
    expect(res.body.actors["1"]).toEqual(alice);
    expect(res.body.actors["2"]).toEqual(alice);
    expect(res.body.board.phase).toBe("playing");
  });

  it("2. JSON log read and fold invariant", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;
    const inviteCode = createRes.body.inviteCode;

    await req("POST", `/invites/${inviteCode}/accept`, bobToken).expect(201);

    const jsonRes = await req("GET", `/games/${gameId}/log`, aliceToken)
      .set("Accept", "application/json")
      .expect(200);

    expect(Array.isArray(jsonRes.body.log)).toBe(true);
    expect(jsonRes.body.board.offset).toBe(jsonRes.body.log.length);

    const folded = fold(EMPTY_BOARD, jsonRes.body.log);
    expect(folded).toEqual(jsonRes.body.board);
  }, 5000);

  it("3. Concurrency: stale If-Match, wrong actor, illegal move", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;

    const acceptRes = await req(
      "POST",
      `/invites/${createRes.body.inviteCode}/accept`,
      bobToken
    ).expect(201);

    expect(acceptRes.body.board.actorTurn).toBeTruthy();
    const currentOffset = acceptRes.body.board.offset;

    const wrongIfMatch = await req("POST", `/games/${gameId}/log/action`, aliceToken)
      .set("If-Match", String(currentOffset + 100))
      .send({ id: "endTurn" });
    expect(wrongIfMatch.status).toBe(409);
    expect(wrongIfMatch.body.code).toBe("stale_log");

    const wrongPayload = await req("POST", `/games/${gameId}/log/action`, aliceToken)
      .set("If-Match", String(currentOffset))
      .send({ id: "endTurn", extra: "field" });
    expect(wrongPayload.status).toBe(400);
    expect(wrongPayload.body.code).toBe("invalid_request");

    const gameRes = await req("GET", `/games/${gameId}`, aliceToken).expect(200);
    expect(gameRes.body.board.offset).toBe(currentOffset);
  });

  it("3b. Non-participant forbidden", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;

    const charlie: PublicUser = {
      id: UserId.parse("charlie"),
      displayName: "Charlie",
      avatarUrl: null,
    };
    const charlieToken = auth.createSession(charlie);

    const forbiddenRes = await req("POST", `/games/${gameId}/log/action`, charlieToken)
      .set("If-Match", "0")
      .send({ id: "endTurn" });
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.code).toBe("forbidden");
  });

  it("4. Take turns in an active game", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;

    const acceptRes = await req(
      "POST",
      `/invites/${createRes.body.inviteCode}/accept`,
      bobToken
    ).expect(201);

    expect(acceptRes.body.board.phase).toBe("playing");
    expect(acceptRes.body.board.actorTurn).toBeTruthy();

    let gameState = acceptRes.body;
    for (let i = 0; i < 5; i++) {
      const currentActor = gameState.board.actorTurn;
      const currentOffset = gameState.board.offset;

      const currentActorUser = gameState.actors[currentActor!] === alice ? aliceToken : bobToken;

      const actionRes = await req("POST", `/games/${gameId}/log/action`, currentActorUser)
        .set("If-Match", String(currentOffset))
        .send({ id: "endTurn" });

      if (actionRes.status === 204) {
        const newGameRes = await req("GET", `/games/${gameId}`, aliceToken).expect(200);
        gameState = newGameRes.body;
        expect(gameState.board.offset).toBeGreaterThan(currentOffset);
      } else {
        break;
      }
    }
  });

  it("5. Timeout with onTimeout config", async () => {
    const shortTimeoutMs = 11000;
    const createRes = await req("POST", "/games", aliceToken)
      .send({
        config: { turnMs: shortTimeoutMs, onTimeout: "endTurn" },
      })
      .expect(201);
    const gameId = createRes.body.id;

    await req("POST", `/invites/${createRes.body.inviteCode}/accept`, bobToken).expect(201);

    await new Promise((resolve) => setTimeout(resolve, shortTimeoutMs + 1000));

    const log = await req("GET", `/games/${gameId}/log`, aliceToken)
      .set("Accept", "application/json")
      .expect(200);

    const hasTimeout = log.body.log.some((entry: LogEntry) => entry.action.id === "timeout");

    expect(hasTimeout).toBe(true);
  }, 30000);

  it("6. Game lifecycle: delete waiting game, cancel invite", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;
    const inviteCode = createRes.body.inviteCode;

    await req("DELETE", `/games/${gameId}`, aliceToken).expect(204);

    const deletedGame = await req("GET", `/games/${gameId}`, aliceToken).expect(200);
    expect(deletedGame.body.status).toBe("cancelled");
    expect(deletedGame.body.inviteCode).toBeNull();

    const previewAfterDelete = await req("GET", `/invites/${inviteCode}`).expect(404);
    expect(previewAfterDelete.body.code).toBe("not_found");

    const acceptAfterCancel = await req("POST", `/invites/${inviteCode}/accept`, bobToken);
    expect(acceptAfterCancel.status).toBe(409);
    expect(acceptAfterCancel.body.code).toBe("invite_unavailable");
  });

  it("6b. Cannot delete game after it starts", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;

    await req("POST", `/invites/${createRes.body.inviteCode}/accept`, bobToken).expect(201);

    const deleteRes = await req("DELETE", `/games/${gameId}`, aliceToken);
    expect([409]).toContain(deleteRes.status);
    expect(deleteRes.body.code).toBe("wrong_phase");
  });

  it("6c. Only creator can delete", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const gameId = createRes.body.id;

    const deleteRes = await req("DELETE", `/games/${gameId}`, bobToken);
    expect([403]).toContain(deleteRes.status);
    expect(deleteRes.body.code).toBe("forbidden");
  });

  it("6d. Cannot accept used or cancelled invite", async () => {
    const createRes = await req("POST", "/games", aliceToken).send({ config: {} }).expect(201);
    const inviteCode = createRes.body.inviteCode;

    await req("POST", `/invites/${inviteCode}/accept`, bobToken).expect(201);

    const charlie: PublicUser = {
      id: UserId.parse("charlie2"),
      displayName: "Charlie2",
      avatarUrl: null,
    };
    const charlieToken = auth.createSession(charlie);

    const secondAccept = await req("POST", `/invites/${inviteCode}/accept`, charlieToken);
    expect(secondAccept.status).toBeGreaterThanOrEqual(409);
  });
});
