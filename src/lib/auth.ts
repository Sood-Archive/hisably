import { supabase, isPreviewMode } from "@/lib/supabase";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  is_disabled: boolean;
}

export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

/** Usernames are the login ID; internally they map to a Supabase Auth email. */
export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@hisably.local`;
}

export async function signIn(username: string, password: string): Promise<void> {
  if (!supabase) throw new Error("Hisably is not configured yet.");
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });
  if (error) throw new Error("Incorrect ID or password. Try again.");
}

export async function signOut(): Promise<void> {
  if (supabase) await supabase.auth.signOut();
}

export async function getProfile(): Promise<Profile | null> {
  if (isPreviewMode) {
    return { id: "preview", username: "preview", display_name: "Preview User", is_disabled: false };
  }
  if (!supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, is_disabled")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !data) return null;
  return data as Profile;
}
