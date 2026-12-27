import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  CreateGame,
  GameId,
  ListGamesQuery,
  type GamePage,
  type GameSummary,
} from "../../api/games";
import type { PublicUser } from "../../api/users";
import { CurrentUser } from "../auth/session.guard";
import { ZodValidationPipe } from "../common/zod.pipe";
import { GamesService } from "./games.service";

const GameParams = z.object({ gameId: GameId });

@Controller("games")
export class GamesController {
  constructor(@Inject(GamesService) private readonly games: GamesService) {}

  @Get()
  listGames(
    @CurrentUser() user: PublicUser,
    @Query(new ZodValidationPipe(ListGamesQuery)) query: z.output<typeof ListGamesQuery>
  ): Promise<GamePage> {
    return this.games.listGames(user, query);
  }

  @Post()
  createGame(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(CreateGame)) body: z.output<typeof CreateGame>
  ): Promise<GameSummary> {
    return this.games.createGame(user, body);
  }

  @Get(":gameId")
  getGame(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(GameParams)) params: z.output<typeof GameParams>
  ): Promise<GameSummary> {
    return this.games.getGame(user, params.gameId);
  }

  @Delete(":gameId")
  @HttpCode(204)
  async deleteGame(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(GameParams)) params: z.output<typeof GameParams>
  ): Promise<void> {
    await this.games.deleteGame(user, params.gameId);
  }
}
