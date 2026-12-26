import "reflect-metadata";
import { Body, Controller, Get, Post } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { API_PREFIX } from "../api/routes";
import { UserId, type PublicUser } from "../api/users";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { DevAuthProvider } from "./auth/auth.provider";
import { CurrentUser, Public } from "./auth/session.guard";
import { ApiException } from "./common/api-error";
import { SESSION_COOKIE } from "./common/cookies";
import { ZodValidationPipe } from "./common/zod.pipe";

const EchoBody = z.strictObject({ name: z.string().min(1) });

@Controller("test")
class TestController {
  @Get("me")
  getMe(@CurrentUser() user: PublicUser): PublicUser {
    return user;
  }

  @Public()
  @Post("echo")
  echo(@Body(new ZodValidationPipe(EchoBody)) body: z.output<typeof EchoBody>) {
    return body;
  }

  @Public()
  @Get("conflict")
  conflict(): never {
    throw new ApiException("stale_log", "Log moved ahead");
  }
}

describe("Server scaffold", () => {
  let app: INestApplication;
  let auth: DevAuthProvider;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestController],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    auth = app.get(DevAuthProvider);
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/v1/health returns 200 ok", async () => {
    const res = await request(app.getHttpServer()).get(`${API_PREFIX}/health`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("rejects protected routes without a valid session cookie", async () => {
    const noCookie = await request(app.getHttpServer()).get(`${API_PREFIX}/test/me`);
    expect(noCookie.status).toBe(401);
    expect(noCookie.body).toMatchObject({ code: "unauthenticated" });

    const badCookie = await request(app.getHttpServer())
      .get(`${API_PREFIX}/test/me`)
      .set("Cookie", `${SESSION_COOKIE}=invalid-token`);
    expect(badCookie.status).toBe(401);
    expect(badCookie.body).toMatchObject({ code: "unauthenticated" });
  });

  it("resolves authenticated user from session cookie", async () => {
    const user: PublicUser = {
      id: UserId.parse("user-1"),
      displayName: "Alice",
      avatarUrl: null,
    };
    const token = auth.createSession(user);

    const res = await request(app.getHttpServer())
      .get(`${API_PREFIX}/test/me`)
      .set("Cookie", `${SESSION_COOKIE}=${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(user);

    auth.revokeSession(token);
    const revoked = await request(app.getHttpServer())
      .get(`${API_PREFIX}/test/me`)
      .set("Cookie", `${SESSION_COOKIE}=${token}`);
    expect(revoked.status).toBe(401);
  });

  it("validates request bodies with ZodValidationPipe", async () => {
    const invalid = await request(app.getHttpServer())
      .post(`${API_PREFIX}/test/echo`)
      .send({ name: "", extra: true });
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe("invalid_request");
    expect(Array.isArray(invalid.body.issues)).toBe(true);
    expect(invalid.body.issues.length).toBeGreaterThan(0);

    const valid = await request(app.getHttpServer())
      .post(`${API_PREFIX}/test/echo`)
      .send({ name: "Hexality" });
    expect(valid.status).toBe(201);
    expect(valid.body).toEqual({ name: "Hexality" });
  });

  it("maps ApiException and HttpException to ApiError responses", async () => {
    const conflict = await request(app.getHttpServer()).get(`${API_PREFIX}/test/conflict`);
    expect(conflict.status).toBe(409);
    expect(conflict.body).toEqual({ code: "stale_log", message: "Log moved ahead" });

    const missing = await request(app.getHttpServer()).get(`${API_PREFIX}/does-not-exist`);
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: "not_found" });
  });
});
