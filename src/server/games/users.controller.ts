import { Body, Controller, Get, Inject, Patch } from "@nestjs/common";
import { z } from "zod";
import { UpdateMe, type Me, type PublicUser } from "../../api/users";
import { USER_STORE, type UserStore } from "../../storage/user.store";
import { CurrentUser } from "../auth/session.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

@Controller("me")
export class UsersController {
  constructor(@Inject(USER_STORE) private readonly users: UserStore) {}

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
}
