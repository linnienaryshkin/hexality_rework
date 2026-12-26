import type { INestApplication } from "@nestjs/common";
import { API_PREFIX } from "../api/routes";
import { ApiExceptionFilter } from "./common/api-error";
import { cookieParserMiddleware } from "./common/cookies";

export interface AppSetupOptions {
  corsOrigin?: string | string[] | boolean;
}

export function configureApp(app: INestApplication, options: AppSetupOptions = {}): void {
  app.setGlobalPrefix(API_PREFIX.replace(/^\/+/, ""));
  app.use(cookieParserMiddleware);
  app.enableCors({
    origin: options.corsOrigin ?? true,
    credentials: true,
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
}
