import type { NextFunction, Request, Response } from "express";

export const SESSION_COOKIE = "hexality_session";

export interface CookieRequest extends Request {
  cookies: Record<string, string> | undefined;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) {
    return cookies;
  }
  for (const part of header.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) {
      continue;
    }
    const name = part.slice(0, eqIdx).trim();
    if (!name) {
      continue;
    }
    const rawValue = part.slice(eqIdx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }
  return cookies;
}

export function cookieParserMiddleware(
  req: CookieRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.cookies) {
    req.cookies = parseCookies(req.headers.cookie);
  }
  next();
}
