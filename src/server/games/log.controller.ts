import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { ClientAction } from "../../api/engine";
import { GameId } from "../../api/games";
import { LOG_OFFSET_HEADER, LogQuery, SSE_HEARTBEAT_MS, type LogEvent } from "../../api/log";
import type { PublicUser } from "../../api/users";
import { CurrentUser } from "../auth/session.guard";
import { ZodValidationPipe } from "../common/zod.pipe";
import { EventsService } from "./events.service";
import { GamesService } from "./games.service";

const GameParams = z.object({ gameId: GameId });
const IfMatchHeaders = z.object({ "if-match": z.coerce.number().int().nonnegative() });
const LastEventIdHeaders = z.object({
  "last-event-id": z.coerce.number().int().nonnegative().optional(),
});

function formatSseEvent(event: LogEvent): string {
  if (event.type === "entry") {
    return `id: ${event.data.offset}\nevent: entry\ndata: ${JSON.stringify(event.data)}\n\n`;
  }
  return `event: game\ndata: ${JSON.stringify(event.data)}\n\n`;
}

@Controller("games/:gameId/log")
export class LogController {
  constructor(
    @Inject(GamesService) private readonly games: GamesService,
    @Inject(EventsService) private readonly events: EventsService
  ) {}

  @Get()
  async readLog(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(GameParams)) params: z.output<typeof GameParams>,
    @Query(new ZodValidationPipe(LogQuery)) query: z.output<typeof LogQuery>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const parsedHeaders = new ZodValidationPipe(LastEventIdHeaders).transform(headers);
    const lastEventId = parsedHeaders["last-event-id"];
    const wantsSse = (req.headers.accept ?? "").includes("text/event-stream");
    if (!wantsSse) {
      const game = await this.games.getFullGame(user, params.gameId);
      res.status(200).json(game);
      return;
    }

    const startOffset = lastEventId !== undefined ? lastEventId + 1 : query.from;
    let nextOffset = startOffset;
    let replaying = true;
    const buffered: LogEvent[] = [];

    const writeEvent = (event: LogEvent) => {
      if (event.type === "entry") {
        if (event.data.offset < nextOffset) return;
        nextOffset = event.data.offset + 1;
      }
      res.write(formatSseEvent(event));
    };

    const unsubscribe = this.events.subscribe(params.gameId, (event) => {
      if (replaying) {
        buffered.push(event);
      } else {
        writeEvent(event);
      }
    });

    let game;
    try {
      game = await this.games.getFullGame(user, params.gameId);
    } catch (err) {
      unsubscribe();
      throw err;
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    for (const entry of game.log) {
      if (entry.offset >= nextOffset) {
        writeEvent({ type: "entry", data: entry });
      }
    }

    replaying = false;
    for (const event of buffered) {
      writeEvent(event);
    }
    buffered.length = 0;

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, SSE_HEARTBEAT_MS);
    if (typeof heartbeat.unref === "function") {
      heartbeat.unref();
    }

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
      res.end();
    });
  }

  @Post("action")
  async castAction(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(GameParams)) params: z.output<typeof GameParams>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body(new ZodValidationPipe(ClientAction)) body: z.output<typeof ClientAction>,
    @Res() res: Response
  ): Promise<void> {
    const { "if-match": ifMatch } = new ZodValidationPipe(IfMatchHeaders).transform(headers);
    const offset = await this.games.castAction(user, params.gameId, ifMatch, body);
    res.setHeader(LOG_OFFSET_HEADER, String(offset));
    res.status(204).send();
  }
}
