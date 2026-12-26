import { Module } from "@nestjs/common";
import { AUTH_PROVIDER, DevAuthProvider } from "./auth.provider";
import { SessionGuard } from "./session.guard";

@Module({
  providers: [
    DevAuthProvider,
    { provide: AUTH_PROVIDER, useExisting: DevAuthProvider },
    SessionGuard,
  ],
  exports: [DevAuthProvider, AUTH_PROVIDER, SessionGuard],
})
export class AuthModule {}
