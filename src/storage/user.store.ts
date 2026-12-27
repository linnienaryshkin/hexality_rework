import type { Me, PublicUser, UserId } from "../api/users";

export const USER_STORE = Symbol("USER_STORE");

export type StoredUser = Me;

export interface UserStore {
  get(id: UserId): Promise<StoredUser | null>;
  upsert(user: StoredUser): Promise<StoredUser>;
  updateDisplayName(id: UserId, displayName: string): Promise<StoredUser | null>;
  toPublic(user: StoredUser): PublicUser;
}
