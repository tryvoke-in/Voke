import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { Loader2, Menu } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { VokeLoader } from "@/components/ui/VokeLoader";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { FIELD } from "./formStyles";
import { HireSidebar } from "./HireSidebar";
import { useWorkspaceCounts } from "./useWorkspaceCounts";

export interface HireAccount {
  user: User;
  companyName: string;
  displayName: string;
}

interface Props {
  /** Page content. Only rendered once the visitor is signed in and has a company name. */
  children: (account: HireAccount) => React.ReactNode;
}

/**
 * Wraps the dashboard: signed-out visitors go to sign in, and anyone without a company
 * name (Google sign-up, or a student login reused here) is asked for one before continuing.
 * Company details live in the account's own metadata.
 */
export const HireAccountGate: React.FC<Props> = ({ children }) => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [company, setCompany] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) navigate("/hire/signup?mode=signin", { replace: true });
      else setUser(data.session.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) navigate("/hire/signup?mode=signin", { replace: true });
      else setUser(session.user); // e.g. the company name changed in Settings
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [navigate]);

  if (!user) return <VokeLoader message="Loading your account..." />;

  const meta = (user.user_metadata || {}) as Record<string, string | undefined>;
  const companyName = meta.account_type === "company" ? meta.company_name?.trim() : "";
  const displayName = meta.full_name || meta.name || user.email || "there";

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/hire", { replace: true });
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const { data, error: err } = await supabase.auth.updateUser({ data: { account_type: "company", company_name: company.trim() } });
    setSaving(false);
    if (err) setError(err.message);
    else if (data.user) setUser(data.user);
  };

  if (!companyName) {
    return (
      <Frame onSignOut={signOut}>
        <div className="mx-auto max-w-md px-5 py-16">
          <h1 className="font-serif text-4xl tracking-tight">One last thing</h1>
          <p className="mt-2 text-sm text-zinc-600">What is your company called? It appears on your openings and interviews.</p>
          <form onSubmit={saveCompany} className="mt-6 space-y-4">
            <label className="block text-sm font-medium" htmlFor="gate-company">Company
              <input id="gate-company" required maxLength={160} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className={FIELD} />
            </label>
            {error && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
            <button type="submit" disabled={saving || company.trim().length < 2}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F6B38] text-[15px] font-semibold text-white hover:bg-[#0B572D] disabled:opacity-70">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Continue
            </button>
          </form>
        </div>
      </Frame>
    );
  }

  return (
    <Frame companyName={companyName} email={user.email ?? undefined} onSignOut={signOut}>
      {children({ user, companyName, displayName })}
    </Frame>
  );
};

const Frame: React.FC<{ companyName?: string; email?: string; onSignOut: () => void; children: React.ReactNode }> = ({
  companyName, email, onSignOut, children,
}) => {
  const { pathname, search } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const counts = useWorkspaceCounts(!!companyName);
  useEffect(() => setMenuOpen(false), [pathname, search]);

  // Still being asked for the company name: nothing to navigate to yet.
  if (!companyName) {
    return (
      <div className="min-h-screen bg-[#f8faf9] font-sans text-zinc-900 antialiased">
        <div className="flex justify-end p-4"><button type="button" onClick={onSignOut} className="text-sm font-medium text-zinc-600 hover:text-zinc-900">Sign out</button></div>
        <main>{children}</main>
      </div>
    );
  }

  const sidebar = <HireSidebar companyName={companyName} email={email} counts={counts} onSignOut={onSignOut} />;
  return (
    <div className="min-h-screen bg-[#f8faf9] font-sans text-zinc-900 antialiased lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-zinc-200 lg:block">{sidebar}</aside>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-zinc-200 bg-white/90 px-3 backdrop-blur lg:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger aria-label="Open menu" className="rounded-lg p-2 text-zinc-700 hover:bg-zinc-100"><Menu className="h-5 w-5" /></SheetTrigger>
          <SheetContent side="left" className="w-72 border-zinc-200 bg-white p-0 text-zinc-900">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Workspace sections</SheetDescription>
            {sidebar}
          </SheetContent>
        </Sheet>
        <span className="truncate font-semibold">{companyName}</span>
      </header>
      <main>{children}</main>
    </div>
  );
};
