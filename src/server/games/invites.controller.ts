import { Controller, Get, Inject, Param, Post } from "@nestjs/common";
import { z } from "zod";
import { InviteCode, type GameSummary, type InvitePreview } from "../../api/games";
import type { PublicUser } from "../../api/users";
import { CurrentUser, Public } from "../auth/session.guard";
import { ZodValidationPipe } from "../common/zod.pipe";
import { GamesService } from "./games.service";

const CodeParams = z.object({ code: InviteCode });

@Controller("invites")
export class InvitesController {
  constructor(@Inject(GamesService) private readonly games: GamesService) {}

  @Public()
  @Get(":code")
  getInvite(
    @Param(new ZodValidationPipe(CodeParams)) params: z.output<typeof CodeParams>
  ): Promise<InvitePreview> {
    return this.games.getInvite(params.code);
  }

  @Post(":code/accept")
  acceptInvite(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(CodeParams)) params: z.output<typeof CodeParams>
  ): Promise<GameSummary> {
    return this.games.acceptInvite(user, params.code);
  }
}
