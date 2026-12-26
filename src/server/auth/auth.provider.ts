import { Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { PublicUser } from "../../api/users";

export const AUTH_PROVIDER = Symbol("AUTH_PROVIDER");

export interface AuthProvider {
  resolveSession(token: string): Promise<PublicUser | null> | PublicUser | null;
}

/**
 * In-memory auth provider for local development and tests.
 * Replace with an OAuth-backed implementation under `AUTH_PROVIDER` in production.
 */
@Injectable()
export class DevAuthProvider implements AuthProvider {
  private readonly sessions = new Map<string, PublicUser>();

  createSession(user: PublicUser): string {
    const token = randomBytes(24).toString("base64url");
    this.sessions.set(token, user);
    return token;
  }

  revokeSession(token: string): void {
    this.sessions.delete(token);
  }

  resolveSession(token: string): PublicUser | null {
    return this.sessions.get(token) ?? null;
  }
}
