import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context, MiddlewareHandler, Next } from "hono";

export const SESSION_COOKIE = "__Host-dexadmin";
const SESSION_TTL_SEC = 12 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX = 5;

type Bindings = {
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  DATABASE_URL?: string;
};

export type AppEnv = { Bindings: Bindings; Variables: { csrf: string } };

const loginAttempts = new Map<string, number[]>();

function prune(ip: string, now: number): number[] {
  const keep = (loginAttempts.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (keep.length) loginAttempts.set(ip, keep);
  else loginAttempts.delete(ip);
  return keep;
}

export function loginAllowed(ip: string): boolean {
  return prune(ip, Date.now()).length < LOGIN_MAX;
}

export function recordLoginFail(ip: string): void {
  const now = Date.now();
  const keep = prune(ip, now);
  keep.push(now);
  loginAttempts.set(ip, keep);
}

export function clientIp(c: Context): string {
  return c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "0";
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ae = new TextEncoder().encode(a);
  const be = new TextEncoder().encode(b);
  const len = Math.max(ae.length, be.length);
  let out = ae.length ^ be.length;
  for (let i = 0; i < len; i++) out |= (ae[i] || 0) ^ (be[i] || 0);
  return out === 0;
}

export async function passwordsMatch(provided: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(provided)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const a = new Uint8Array(ha);
  const b = new Uint8Array(hb);
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a[i] ^ b[i];
  return out === 0 && timingSafeEqualStr(provided.length.toString(), expected.length.toString()) || out === 0;
}

// The length check above is not secret; the digest compare is constant-time.
// Re-do a clean version:
export async function checkPassword(provided: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const ha = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("dex-admin:" + provided)));
  const hb = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("dex-admin:" + expected)));
  let out = 0;
  for (let i = 0; i < ha.length; i++) out |= ha[i] ^ hb[i];
  return out === 0;
}

export type Session = { exp: number; csrf: string };

export async function readSession(c: Context<AppEnv>): Promise<Session | null> {
  const secret = c.env.SESSION_SECRET;
  if (!secret) return null;
  const raw = getCookie(c, SESSION_COOKIE);
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [expStr, csrf, sig] = parts;
  const data = `${expStr}.${csrf}`;
  const expect = await hmac(secret, data);
  if (!timingSafeEqualStr(sig, expect)) return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
  if (!csrf || csrf.length < 16) return null;
  return { exp, csrf };
}

export async function setSession(c: Context<AppEnv>, csrf: string): Promise<void> {
  const secret = c.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET missing");
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const data = `${exp}.${csrf}`;
  const sig = await hmac(secret, data);
  setCookie(c, SESSION_COOKIE, `${data}.${sig}`, {
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearSession(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
}

export function newCsrf(): string {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next: Next) => {
  const s = await readSession(c);
  if (!s) return c.text("Unauthorized", 401, { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" });
  c.set("csrf", s.csrf);
  await next();
};

export async function requireCsrf(c: Context<AppEnv>, form: FormData): Promise<string | null> {
  const s = await readSession(c);
  const got = String(form.get("csrf") || "");
  if (!s || !got || !timingSafeEqualStr(got, s.csrf)) return "Invalid or missing CSRF token. Reload and try again.";
  return null;
}
