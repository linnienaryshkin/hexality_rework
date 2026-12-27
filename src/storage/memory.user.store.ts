import type { PublicUser, UserId } from "../api/users";
import type { StoredUser, UserStore } from "./user.store";

export class InMemoryUserStore implements UserStore {
  private readonly users = new Map<string, StoredUser>();

  async get(id: UserId): Promise<StoredUser | null> {
    const user = this.users.get(id);
    return user ? { ...user, providers: [...user.providers] } : null;
  }

  async upsert(user: StoredUser): Promise<StoredUser> {
    const copy: StoredUser = { ...user, providers: [...user.providers] };
    this.users.set(copy.id, copy);
    return { ...copy, providers: [...copy.providers] };
  }

  async updateDisplayName(id: UserId, displayName: string): Promise<StoredUser | null> {
    const existing = this.users.get(id);
    if (!existing) return null;
    const updated: StoredUser = { ...existing, displayName, providers: [...existing.providers] };
    this.users.set(id, updated);
    return { ...updated, providers: [...updated.providers] };
  }

  toPublic(user: StoredUser): PublicUser {
    return {
      id: user.id,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
    };
  }
}
