/** USERs: accounts. Sign-in is OAuth only (Google, GitHub); the session is a cookie. */
import { z } from "zod";

export const UserId = z.string().min(1).brand<"UserId">();
export type UserId = z.infer<typeof UserId>;

export const AuthProvider = z.enum(["google", "github"]);
export type AuthProvider = z.infer<typeof AuthProvider>;

/** What anyone may see about a user. */
export const PublicUser = z.object({
  id: UserId,
  displayName: z.string().min(1).max(32),
  avatarUrl: z.url().nullable(),
});
export type PublicUser = z.infer<typeof PublicUser>;

/** The signed-in user (`GET /me`). */
export const Me = PublicUser.extend({
  providers: z.array(AuthProvider).min(1),
  createdAt: z.number(),
});
export type Me = z.infer<typeof Me>;

export const UpdateMe = z.strictObject({
  displayName: z.string().trim().min(1).max(32),
});
export type UpdateMe = z.infer<typeof UpdateMe>;
