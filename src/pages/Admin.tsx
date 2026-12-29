import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Brand, BrandMark } from "@/components/Brand";
import Footer from "@/components/Footer";
import { ApiError } from "@/lib/api";
import { USERNAME_RE } from "@/lib/auth";
import {
  MAX_USERS,
  adminLogin,
  adminLogout,
  checkAdminSession,
  createAdminUser,
  deleteAdminUser,
  listAdminUsers,
  resetAdminUserPassword,
  setAdminUserDisabled,
  type AdminUser,
} from "@/lib/admin";

type State = "checking" | "locked" | "unlocked";

function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export default function Admin() {
  const [state, setState] = useState<State>("checking");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  const loadUsers = useCallback(async () => {
    const { users } = await listAdminUsers();
    setUsers(users);
  }, []);

  useEffect(() => {
    checkAdminSession()
      .then(async () => {
        setState("unlocked");
        await loadUsers().catch(() => {});
      })
      .catch(() => setState("locked"));
  }, [loadUsers]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (!code || isWorking) return;
    setIsWorking(true);
    setError(null);
    try {
      await adminLogin(code);
      setCode("");
      setState("unlocked");
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError("Incorrect admin code. Try again.");
      else if (err instanceof ApiError && err.status === 429) setError("Too many attempts. Please wait a few minutes.");
      else setError("Something went wrong. Please try again.");
    } finally {
      setIsWorking(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const id = username.trim().toLowerCase();
    if (!USERNAME_RE.test(id)) {
      setError("ID must be 3–32 characters: lowercase letters, numbers, dot, dash or underscore.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setIsWorking(true);
    try {
      await createAdminUser({ username: id, display_name: displayName.trim() || id, password });
      setNotice(`Account created. Give them ID “${id}” and the password you set — it can't be viewed again.`);
      setDisplayName("");
      setUsername("");
      setPassword("");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the account.");
    } finally {
      setIsWorking(false);
    }
  }

  async function run(action: () => Promise<unknown>, success: string) {
    setError(null);
    setNotice(null);
    setIsWorking(true);
    try {
      await action();
      setNotice(success);
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setIsWorking(false);
    }
  }

  if (state === "checking") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5">
        <BrandMark className="size-16 animate-fade-in" />
        <p className="font-serif text-2xl text-foreground">Hisably Admin</p>
        <div className="gold-rule w-24 animate-pulse" />
        <Footer className="mt-10" />
      </div>
    );
  }

  if (state === "locked") {
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[34rem] -translate-x-1/2 rounded-full bg-gold-soft/20 blur-3xl" />
        <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] bg-card px-7 py-10 shadow-lux-lg ring-1 ring-border animate-fade-up sm:px-10">
          <Brand />
          <h1 className="mt-8 font-serif text-3xl text-foreground">Admin</h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-gold" />
            Enter the admin access code to manage accounts.
          </p>
          <form onSubmit={handleLogin} className="mt-8 flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="admin-code" className="eyebrow">Admin access code</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-gold" />
                <Input
                  id="admin-code"
                  type={showCode ? "text" : "password"}
                  autoComplete="off"
                  autoFocus
                  placeholder="••••••••"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={isWorking}
                  className="h-14 rounded-2xl border-input bg-background/60 pl-11 pr-12 text-base tracking-[0.2em] shadow-inner focus-visible:border-gold focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-gold/15"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  aria-label={showCode ? "Hide admin code" : "Show admin code"}
                  className="absolute right-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  {showCode ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {error && (
              <p role="alert" className="rounded-2xl border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={!code || isWorking} className="h-14 rounded-2xl bg-ink text-[15px] font-medium text-[#eef7e6] shadow-lux hover:bg-ink-soft disabled:opacity-40">
              {isWorking ? "Verifying…" : "Unlock admin"}
            </Button>
          </form>
        </div>
        <Footer className="relative mt-10 px-0 sm:px-0" />
      </div>
    );
  }

  const atLimit = users.length >= MAX_USERS;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-3">
            <span className="eyebrow hidden sm:block">Admin · {users.length}/{MAX_USERS} users</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => run(async () => { await adminLogout(); setState("locked"); }, "")}
              disabled={isWorking}
            >
              Lock admin
            </Button>
          </div>
        </div>
        <div className="gold-rule opacity-60" />
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 pb-16 pt-8 animate-fade-up sm:px-6 sm:pt-12">
        <section className="ink-panel relative overflow-hidden rounded-[2rem] px-6 py-8 sm:px-10 sm:py-10">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-gold-soft">
            <ShieldCheck className="size-4" /> Hisably Admin
          </p>
          <h1 className="mt-4 font-serif text-4xl text-[#eef7e6] sm:text-5xl">
            {users.length} of {MAX_USERS} accounts
          </h1>
          <p className="mt-3 max-w-md text-sm text-[#eef7e6]/60">
            Only you can create accounts here. Passwords are hashed and can't be viewed after they're set.
          </p>
        </section>

        {notice && <p className="rounded-2xl border border-gold/30 bg-gold-pale/30 px-4 py-3 text-sm text-foreground">{notice}</p>}
        {error && <p role="alert" className="rounded-2xl border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive">{error}</p>}

        <section className="lux-card px-6 py-7 sm:px-8">
          <h2 className="flex items-center gap-2 font-serif text-2xl text-foreground">
            <UserPlus className="size-5 text-gold" /> Create account
          </h2>
          {atLimit ? (
            <p className="mt-3 text-sm text-muted-foreground">
              All {MAX_USERS} accounts are in use. Delete an account to create a new one.
            </p>
          ) : (
            <form onSubmit={handleCreate} className="mt-6 grid gap-5 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="display-name" className="eyebrow">Name</Label>
                <Input id="display-name" placeholder="Full name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} disabled={isWorking} className="h-12 rounded-2xl" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="new-username" className="eyebrow">Login ID</Label>
                <Input id="new-username" placeholder="e.g. user-one" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} disabled={isWorking} className="h-12 rounded-2xl" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="new-password" className="eyebrow">Password</Label>
                <div className="flex gap-2">
                  <Input id="new-password" type="text" placeholder="Set a password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={isWorking} className="h-12 rounded-2xl" />
                  <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())} disabled={isWorking} className="h-12 shrink-0 rounded-2xl">
                    Generate
                  </Button>
                </div>
              </div>
              <Button type="submit" disabled={isWorking || !username || !password} className="h-12 rounded-2xl bg-ink text-[#eef7e6] hover:bg-ink-soft disabled:opacity-40 sm:col-span-3">
                {isWorking ? "Creating…" : "Create account"}
              </Button>
            </form>
          )}
        </section>

        <section className="lux-card px-6 py-7 sm:px-8">
          <h2 className="font-serif text-2xl text-foreground">Users</h2>
          {users.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No accounts yet. Create the first one above.</p>
          ) : (
            <ul className="mt-5 flex flex-col divide-y divide-border/70">
              {users.map((user) => (
                <li key={user.id} className="flex flex-col gap-3 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">
                        {user.display_name}{" "}
                        <span className="text-sm text-muted-foreground">· {user.username}</span>
                        {user.is_disabled && (
                          <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Disabled</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {user.last_sign_in_at ? `Last signed in ${new Date(user.last_sign_in_at).toLocaleDateString("en-IN")}` : "Never signed in"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" disabled={isWorking} onClick={() => { setResetFor(resetFor === user.id ? null : user.id); setResetPassword(""); }}>
                        <KeyRound className="size-4" /> Reset password
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isWorking}
                        onClick={() => run(() => setAdminUserDisabled(user.id, !user.is_disabled), user.is_disabled ? `${user.username} enabled.` : `${user.username} disabled.`)}
                      >
                        {user.is_disabled ? "Enable" : "Disable"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isWorking}
                        onClick={() => {
                          if (window.confirm(`Delete ${user.display_name} (${user.username}) and all their expenses? This can't be undone.`)) {
                            void run(() => deleteAdminUser(user.id), `${user.username} deleted.`);
                          }
                        }}
                      >
                        <Trash2 className="size-4" /> Delete
                      </Button>
                    </div>
                  </div>
                  {resetFor === user.id && (
                    <form
                      className="flex flex-wrap gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (resetPassword.length < 8) { setError("Password must be at least 8 characters."); return; }
                        void run(async () => { await resetAdminUserPassword(user.id, resetPassword); setResetFor(null); }, `Password reset for ${user.username}. Give them the new password.`);
                      }}
                    >
                      <Input type="text" placeholder="New password" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} className="h-11 max-w-xs rounded-2xl" />
                      <Button type="button" variant="outline" onClick={() => setResetPassword(generatePassword())} className="h-11 rounded-2xl">Generate</Button>
                      <Button type="submit" disabled={isWorking || !resetPassword} className="h-11 rounded-2xl bg-ink text-[#eef7e6] hover:bg-ink-soft disabled:opacity-40">
                        Set password
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
