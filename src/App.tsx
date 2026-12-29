import { useEffect, useState } from "react";
import Login from "@/pages/Login";
import Admin from "@/pages/Admin";
import Dashboard from "@/pages/Dashboard";
import History from "@/pages/History";
import Analytics from "@/pages/Analytics";
import Nav, { type View } from "@/components/Nav";
import { BrandMark } from "@/components/Brand";
import Footer from "@/components/Footer";
import { supabase, isPreviewMode } from "@/lib/supabase";
import { getProfile, signOut, type Profile } from "@/lib/auth";

type AuthState = "checking" | "authenticated" | "unauthenticated";

export default function App() {
  const isAdminRoute = window.location.pathname === "/admin";
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<View>("dashboard");

  useEffect(() => {
    if (isAdminRoute) return;
    let cancelled = false;

    async function resolve() {
      const p = await getProfile().catch(() => null);
      if (cancelled) return;
      if (p && !p.is_disabled) {
        setProfile(p);
        setAuthState("authenticated");
      } else {
        if (p?.is_disabled) await signOut().catch(() => {});
        setProfile(null);
        setAuthState("unauthenticated");
      }
    }

    void resolve();
    const subscription = supabase?.auth.onAuthStateChange(() => {
      void resolve();
    }).data.subscription;

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, [isAdminRoute]);

  if (isAdminRoute) return <Admin />;

  if (authState === "checking") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5">
        <BrandMark className="size-16 animate-fade-in" />
        <div className="text-center animate-fade-in">
          <p className="font-serif text-2xl text-foreground">Hisably</p>
          <p className="eyebrow mt-2">Opening your ledger</p>
        </div>
        <div className="gold-rule w-24 animate-pulse" />
        <Footer className="mt-10" />
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return <Login onSuccess={() => setAuthState("checking")} />;
  }

  return (
    <div className="min-h-dvh">
      <Nav
        current={view}
        onNavigate={setView}
        displayName={profile?.display_name}
        onSignOut={() => {
          if (isPreviewMode) return;
          void signOut().then(() => setAuthState("unauthenticated"));
        }}
      />
      <main
        key={view}
        className="mx-auto max-w-5xl px-4 pb-16 pt-8 animate-fade-up sm:px-6 sm:pt-12"
      >
        {view === "dashboard" && <Dashboard />}
        {view === "history" && <History />}
        {view === "analytics" && <Analytics />}
      </main>
      <Footer />
    </div>
  );
}
