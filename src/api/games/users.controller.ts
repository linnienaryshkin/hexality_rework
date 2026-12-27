import { Body, Controller, Get, Inject, Patch, Post, Query, Res } from "@nestjs/common";
import { Response } from "express";
import { z } from "zod";
import { UpdateMe, type Me, type PublicUser } from "@api";
import { USER_STORE, type UserStore } from "../storage/user.store";
import { CurrentUser, Public } from "../auth/session.guard";
import { ZodValidationPipe } from "../common/zod.pipe";
import { AUTH_PROVIDER, type AuthProvider } from "../auth/auth.provider";
import { SESSION_COOKIE } from "../common/cookies";

@Controller("me")
export class UsersController {
  constructor(
    @Inject(USER_STORE) private readonly users: UserStore,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider
  ) {}

  private async ensureUser(user: PublicUser): Promise<Me> {
    const existing = await this.users.get(user.id);
    if (existing) return existing;
    return this.users.upsert({
      id: user.id,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      providers: ["github"],
      createdAt: Date.now(),
    });
  }

  @Get()
  getMe(@CurrentUser() user: PublicUser): Promise<Me> {
    return this.ensureUser(user);
  }

  @Patch()
  async updateMe(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(UpdateMe)) body: z.output<typeof UpdateMe>
  ): Promise<Me> {
    await this.ensureUser(user);
    const updated = await this.users.updateDisplayName(user.id, body.displayName);
    return updated!;
  }

  @Public()
  @Post("guest-login")
  guestLogin(@Query("name") name: string, @Res() res: Response): void {
    // Guest login: create a session with a custom name
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const provider = this.auth as any;
    if (!provider.createSession) {
      res.status(500).json({ error: "Auth provider not available" });
      return;
    }

    const displayName = name || `Guest ${Math.random().toString(36).substring(2, 7)}`;
    const token = provider.createSession({
      id: `guest-${Date.now()}`,
      displayName,
      avatarUrl: null,
    });

    res.cookie(SESSION_COOKIE, token, { httpOnly: true, path: "/" });
    res.json({ status: "logged in", user: displayName });
  }
}
