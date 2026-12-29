import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Brand, BrandMark } from "@/components/Brand";
import Footer from "@/components/Footer";
import { signIn } from "@/lib/auth";

export default function Login({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username || !password || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await signIn(username, password);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "h-12 rounded-2xl border-input bg-background/60 pl-11 pr-12 text-base shadow-inner transition-all placeholder:text-muted-foreground/50 focus-visible:border-gold focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-gold/15";

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-5 sm:px-6 sm:py-6">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[34rem] -translate-x-1/2 rounded-full bg-gold-soft/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -right-24 size-[26rem] rounded-full bg-gold-pale/50 blur-3xl" />

      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] shadow-lux-lg ring-1 ring-border animate-fade-up lg:grid-cols-[1.1fr_1fr]">
        <section className="ink-panel relative flex flex-col justify-between gap-4 px-6 py-5 sm:gap-6 sm:px-10 sm:py-8">
          <Brand dark />
          <div>
            <BrandMark className="mb-4 hidden size-16 sm:block lg:size-20" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold-soft">
              Private ledger
            </p>
            <h1 className="mt-3 font-serif text-3xl leading-[1.05] sm:text-5xl text-[#eef7e6]">
              Every rupee,
              <br />
              <span className="italic text-gold-pale">precisely</span> accounted.
            </h1>
            <div className="gold-rule mt-5 hidden w-40 sm:block" />
            <p className="mt-4 hidden max-w-sm text-[15px] leading-relaxed text-[#eef7e6]/65 sm:block">
              Hisably keeps your expenses private — only you can see your ledger.
            </p>
          </div>
          <p className="hidden items-center gap-2 text-xs tracking-wide text-[#eef7e6]/50 sm:flex">
            <ShieldCheck className="size-4 shrink-0 text-gold-soft" />
            Invite-only. Accounts are created by the admin.
          </p>
        </section>

        <section className="flex flex-col justify-center bg-card px-6 py-6 sm:px-10 sm:py-8">
          <h2 className="font-serif text-3xl text-foreground">Welcome back</h2>
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="username" className="eyebrow">Your ID</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-gold" />
                <Input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoFocus
                  placeholder="your-id"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isSubmitting}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password" className="eyebrow">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-gold" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-2xl border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm text-destructive animate-fade-in">
                {error}
              </p>
            )}

            <Button
              type="submit"
              disabled={!username || !password || isSubmitting}
              className="h-12 rounded-2xl bg-ink text-[15px] font-medium tracking-wide text-[#eef7e6] shadow-lux transition-all hover:bg-ink-soft hover:shadow-lux-lg disabled:opacity-40"
            >
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </section>
      </div>
      <Footer className="relative mt-5 px-0 sm:px-0" />
    </div>
  );
}
