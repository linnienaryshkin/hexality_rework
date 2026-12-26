import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { API_PREFIX } from "../api/routes";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";

function parseCorsOrigin(raw: string | undefined): string | string[] | boolean {
  if (!raw) {
    return true;
  }
  const origins = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (origins.length === 0) {
    return true;
  }
  return origins.length === 1 ? origins[0] : origins;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const corsOrigin = parseCorsOrigin(process.env.CORS_ORIGIN);
  configureApp(app, { corsOrigin });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  new Logger("Bootstrap").log(`Server listening on http://localhost:${port}${API_PREFIX}`);
}

void bootstrap();
