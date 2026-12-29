// Hisably admin API — same-origin Vercel serverless function.
//
// This intentionally does NOT run as a Supabase Edge Function: the app is
// served from vercel.app, so a session cookie set from supabase.co would be
// a cross-site SameSite=None cookie, which Safari/iOS blocks as third-party.
// Running here keeps the admin session cookie first-party
// (HttpOnly; Secure; SameSite=Lax), so enter-once unlock works on iPhone.
//
// Account management only — this function never reads or returns any user's
// expenses. The service-role key and admin secrets live only in Vercel
// server env vars (no VITE_ prefix) and never reach the browser.

import { createHash, createHmac, pbkdf2, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const pbkdf2Async = promisify(pbkdf2);

const MAX_USERS = 3;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_RE = /^(?:[0-9a-f]{2})+$/i;
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MINUTES = 15;
const ACCESS_CODE_ITERATIONS = 600_000;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 365; // ~1 year: enter once, stay unlocked
const SESSION_COOKIE = "hisably_admin";

// Minimal structural types for the Vercel Node runtime, so this file needs
// no extra dependency (@vercel/node) just for types.
interface AdminRequest {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface AdminResponse {
  status: (code: number) => AdminResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function header(req: AdminRequest, name: string): string {
  const value = req.headers[name];
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

/** Path after /api/admin, e.g. "/users/<id>/password". */
function routePath(req: AdminRequest): string {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  const rest = pathname.replace(/^\/api\/admin/, "");
  return rest === "" ? "/" : rest;
}

function parseBody(req: AdminRequest): Record<string, unknown> | null {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string" && req.body.length > 0) {
    try {
      const parsed: unknown = JSON.parse(req.body);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

// ------------------------------------------------------------- CSRF / origin
// Same-origin cookie auth: reject anything that is not clearly same-origin.
// Browsers send Origin on every POST/PATCH/DELETE fetch, and Sec-Fetch-Site
// on all fetches; a cross-site request fails both checks.
function isSameOrigin(req: AdminRequest): boolean {
  const fetchSite = header(req, "sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  const origin = header(req, "origin");
  if (origin) {
    const host = header(req, "x-forwarded-host") || header(req, "host");
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  // No Origin header: only trust it when the browser vouches same-origin.
  return fetchSite === "same-origin" || fetchSite === "none";
}

// ------------------------------------------------------------------ session
function createSessionToken(secret: string): string {
  const expiry = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `admin:${expiry}`;
  const signature = createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

function verifySessionToken(token: string, secret: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  if (!payload.startsWith("admin:") || !HEX_RE.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const submitted = Buffer.from(signature, "hex");
  if (submitted.length !== expected.length) return false;
  if (!timingSafeEqual(submitted, expected)) return false;
  const expiry = Number.parseInt(payload.slice("admin:".length), 10);
  return !Number.isNaN(expiry) && Date.now() / 1000 < expiry;
}

function getSessionCookie(req: AdminRequest): string | null {
  const match = header(req, "cookie").match(
    new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`),
  );
  return match ? match[1] : null;
}

function isAdmin(req: AdminRequest): boolean {
  const token = getSessionCookie(req);
  const secret = process.env.ADMIN_SESSION_SECRET;
  return Boolean(token && secret && verifySessionToken(token, secret));
}

// First-party cookie: set by the same origin that serves the app, so
// SameSite=Lax is enough and Safari/iOS accepts it.
function sessionCookieHeader(token: string): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;
}

function clearCookieHeader(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

// ------------------------------------------------------------------ supabase
function supabaseAdminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// -------------------------------------------------------------------- handler
export default async function handler(
  req: AdminRequest,
  res: AdminResponse,
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const json = (body: unknown, status: number) => {
    res.status(status).json(body);
  };

  try {
    const path = routePath(req);
    const method = req.method ?? "GET";

    // No CORS: this API is same-origin only.
    if (method === "OPTIONS") return json({ error: "Method not allowed" }, 405);
    if (method !== "GET" && !isSameOrigin(req)) {
      return json({ error: "Forbidden" }, 403);
    }
    if (method === "GET" && header(req, "sec-fetch-site") === "cross-site") {
      return json({ error: "Forbidden" }, 403);
    }

    // ---------------------------------------------------------- session
    if (path === "/session" && method === "GET") {
      return isAdmin(req)
        ? json({ authenticated: true }, 200)
        : json({ authenticated: false }, 401);
    }

    // ------------------------------------------------------------ login
    if (path === "/login" && method === "POST") {
      const supabaseAdmin = supabaseAdminClient();
      const salt = process.env.ADMIN_ACCESS_CODE_SALT;
      const expectedHash = process.env.ADMIN_ACCESS_CODE_HASH;
      const sessionSecret = process.env.ADMIN_SESSION_SECRET;
      if (
        !supabaseAdmin ||
        !salt ||
        !expectedHash ||
        !sessionSecret ||
        !HEX_RE.test(salt) ||
        !HEX_RE.test(expectedHash)
      ) {
        return json({ error: "Server configuration error" }, 500);
      }

      // Rate limit by hashed IP, backed by the admin_access_attempts table.
      const rawIp =
        header(req, "x-forwarded-for").split(",")[0].trim() ||
        header(req, "x-real-ip") ||
        "unknown";
      const ipHash = createHash("sha256").update(rawIp).digest("hex");
      const windowStart = new Date(
        Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
      ).toISOString();
      const { count, error: countError } = await supabaseAdmin
        .from("admin_access_attempts")
        .select("id", { count: "exact", head: true })
        .eq("ip_hash", ipHash)
        .gte("attempted_at", windowStart);
      if (countError) return json({ error: "Internal error" }, 500);
      if ((count ?? 0) >= RATE_LIMIT_MAX_ATTEMPTS) {
        return json({ error: "Too many attempts. Try again later." }, 429);
      }
      await supabaseAdmin.from("admin_access_attempts").insert({ ip_hash: ipHash });

      const body = parseBody(req);
      if (!body) return json({ error: "Invalid request" }, 400);
      if (typeof body.code !== "string" || body.code.length === 0) {
        return json({ error: "Admin code required" }, 400);
      }

      // Same PBKDF2 params as scripts/hash-admin-code.mjs.
      const submittedHash = await pbkdf2Async(
        body.code,
        Buffer.from(salt, "hex"),
        ACCESS_CODE_ITERATIONS,
        32,
        "sha256",
      );
      const expected = Buffer.from(expectedHash, "hex");
      if (
        submittedHash.length !== expected.length ||
        !timingSafeEqual(submittedHash, expected)
      ) {
        return json({ error: "Invalid admin code" }, 401);
      }

      res.setHeader("Set-Cookie", sessionCookieHeader(createSessionToken(sessionSecret)));
      return json({ success: true }, 200);
    }

    // ----------------------------------------------------------- logout
    if (path === "/logout" && method === "POST") {
      res.setHeader("Set-Cookie", clearCookieHeader());
      return json({ success: true }, 200);
    }

    // ------------------------------------------- everything below: admin
    if (!isAdmin(req)) return json({ error: "Unauthorized" }, 401);
    const supabaseAdmin = supabaseAdminClient();
    if (!supabaseAdmin) return json({ error: "Server configuration error" }, 500);

    // ------------------------------------------------------ list users
    if (path === "/users" && method === "GET") {
      const { data: profiles, error } = await supabaseAdmin
        .from("profiles")
        .select("id, username, display_name, is_disabled, created_at")
        .order("created_at", { ascending: true });
      if (error) return json({ error: "Failed to load users" }, 500);

      const { data: authList } = await supabaseAdmin.auth.admin.listUsers();
      const lastSignIn = new Map(
        (authList?.users ?? []).map((u) => [u.id, u.last_sign_in_at ?? null]),
      );
      const users = (profiles ?? []).map((p) => ({
        ...p,
        last_sign_in_at: lastSignIn.get(p.id) ?? null,
      }));
      return json({ users }, 200);
    }

    // ---------------------------------------------------- create user
    if (path === "/users" && method === "POST") {
      const body = parseBody(req);
      if (!body) return json({ error: "Invalid request body" }, 400);
      const username =
        typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      const displayName =
        typeof body.display_name === "string" && body.display_name.trim()
          ? body.display_name.trim()
          : username;
      const password = typeof body.password === "string" ? body.password : "";

      if (!USERNAME_RE.test(username)) {
        return json(
          { error: "ID must be 3-32 characters: lowercase letters, numbers, dot, dash or underscore." },
          400,
        );
      }
      if (password.length < 8) {
        return json({ error: "Password must be at least 8 characters." }, 400);
      }

      const { count, error: countError } = await supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true });
      if (countError) return json({ error: "Internal error" }, 500);
      if ((count ?? 0) >= MAX_USERS) {
        return json({ error: `Hisably is limited to ${MAX_USERS} user accounts.` }, 409);
      }

      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: `${username}@hisably.local`,
        password,
        email_confirm: true,
        user_metadata: { username, display_name: displayName },
      });
      if (error || !data.user) {
        const message = error?.message ?? "Failed to create account";
        const status = /already|exists|registered/i.test(message) ? 409 : 500;
        return json(
          { error: status === 409 ? "That ID is already taken." : message },
          status,
        );
      }

      return json(
        {
          user: {
            id: data.user.id,
            username,
            display_name: displayName,
            is_disabled: false,
            created_at: data.user.created_at,
            last_sign_in_at: null,
          },
        },
        201,
      );
    }

    // ------------------------------------------- per-user actions
    const userMatch = path.match(/^\/users\/([^/]+)(\/password)?$/);
    if (userMatch) {
      const id = userMatch[1];
      if (!UUID_RE.test(id)) return json({ error: "Invalid user id" }, 400);

      if (userMatch[2] === "/password" && method === "PATCH") {
        const body = parseBody(req);
        if (!body) return json({ error: "Invalid request body" }, 400);
        if (typeof body.password !== "string" || body.password.length < 8) {
          return json({ error: "Password must be at least 8 characters." }, 400);
        }
        const { error } = await supabaseAdmin.auth.admin.updateUserById(id, {
          password: body.password,
        });
        if (error) return json({ error: "Failed to reset password" }, 500);
        return json({ success: true }, 200);
      }

      if (!userMatch[2] && method === "PATCH") {
        const body = parseBody(req);
        if (!body) return json({ error: "Invalid request body" }, 400);
        if (typeof body.is_disabled !== "boolean") {
          return json({ error: "is_disabled must be a boolean" }, 400);
        }
        const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, {
          ban_duration: body.is_disabled ? "876000h" : "none",
        });
        if (authError) return json({ error: "Failed to update user" }, 500);
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ is_disabled: body.is_disabled })
          .eq("id", id);
        if (error) return json({ error: "Failed to update user" }, 500);
        return json({ success: true }, 200);
      }

      if (!userMatch[2] && method === "DELETE") {
        // Cascades to profile, expenses, summaries and push subscriptions.
        const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
        if (error) return json({ error: "Failed to delete user" }, 500);
        return json({ success: true }, 200);
      }
    }

    return json({ error: "Not found" }, 404);
  } catch (err) {
    console.error("Admin API error:", err);
    return json({ error: "Internal error" }, 500);
  }
}
