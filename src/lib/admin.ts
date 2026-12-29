import { isPreviewMode } from "@/lib/supabase";
import { ApiError } from "@/lib/api";

export interface AdminUser {
  id: string;
  username: string;
  display_name: string;
  is_disabled: boolean;
  created_at: string;
  last_sign_in_at: string | null;
}

const previewUsers: AdminUser[] = [
  { id: "u1", username: "user-one", display_name: "Preview User", is_disabled: false, created_at: "", last_sign_in_at: null },
];

async function adminRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  if (isPreviewMode) {
    if (path === "/session") return { authenticated: true } as T;
    if (path === "/users" && (!options.method || options.method === "GET")) return { users: previewUsers } as T;
    return { success: true } as T;
  }
  // Same-origin Vercel function (api/admin/[...path].ts) so the admin
  // session cookie is first-party and works on Safari/iOS.
  const res = await fetch(`/api/admin${path}`, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* no JSON body */ }
  // Fail closed: a non-JSON 200 (e.g. the SPA page served for an API route)
  // must never be treated as a successful admin response.
  if (res.ok && (data === null || typeof data !== "object")) {
    throw new ApiError("Admin API unavailable.", res.status);
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export async function checkAdminSession(): Promise<{ authenticated: true }> {
  const data = await adminRequest<{ authenticated?: unknown }>("/session");
  if (data.authenticated !== true) throw new ApiError("Unauthorized", 401);
  return { authenticated: true };
}
export function adminLogin(code: string): Promise<{ success: true }> {
  return adminRequest("/login", { method: "POST", body: { code } });
}
export function adminLogout(): Promise<{ success: true }> {
  return adminRequest("/logout", { method: "POST", body: {} });
}
export function listAdminUsers(): Promise<{ users: AdminUser[] }> {
  return adminRequest("/users");
}
export function createAdminUser(input: { username: string; display_name: string; password: string }): Promise<{ user: AdminUser }> {
  return adminRequest("/users", { method: "POST", body: input });
}
export function resetAdminUserPassword(id: string, password: string): Promise<{ success: true }> {
  return adminRequest(`/users/${encodeURIComponent(id)}/password`, { method: "PATCH", body: { password } });
}
export function setAdminUserDisabled(id: string, disabled: boolean): Promise<{ success: true }> {
  return adminRequest(`/users/${encodeURIComponent(id)}`, { method: "PATCH", body: { is_disabled: disabled } });
}
export function deleteAdminUser(id: string): Promise<{ success: true }> {
  return adminRequest(`/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}
