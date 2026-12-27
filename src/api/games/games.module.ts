import { Module } from "@nestjs/common";
import { GAME_STORE } from "../storage/game.store";
import { InMemoryGameStore } from "../storage/memory.game.store";
import { InMemoryUserStore } from "../storage/memory.user.store";
import { USER_STORE } from "../storage/user.store";
import { AuthModule } from "../auth/auth.module";
import { ClockService } from "./clock.service";
import { EventsService } from "./events.service";
import { GamesController } from "./games.controller";
import { GamesService } from "./games.service";
import { InvitesController } from "./invites.controller";
import { LogController } from "./log.controller";
import { UsersController } from "./users.controller";

@Module({
  imports: [AuthModule],
  controllers: [GamesController, LogController, InvitesController, UsersController],
  providers: [
    { provide: GAME_STORE, useClass: InMemoryGameStore },
    { provide: USER_STORE, useClass: InMemoryUserStore },
    EventsService,
    ClockService,
    GamesService,
  ],
  exports: [GAME_STORE, USER_STORE, EventsService, ClockService, GamesService, AuthModule],
})
export class GamesModule {}
