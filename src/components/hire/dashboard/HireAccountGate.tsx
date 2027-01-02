import React, { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { Loader2, Menu } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { VokeLoader } from "@/components/ui/VokeLoader";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Workspace, hireTeamService } from "@/services/hireTeamService";
import { FIELD } from "./formStyles";
import { HireSidebar } from "./HireSidebar";
import { ErrorNote, SECONDARY } from "./ui";
import { useWorkspaceCounts } from "./useWorkspaceCounts";

export interface HireAccount {
  user: User;
  companyName: string;
  displayName: string;
  me: Workspace["me"];
  company: Workspace["company"];
  team: Workspace["team"];
  /** Can add jobs and run hiring: admins and recruiters. */
  canRecruit: boolean;
  /** Fetches the workspace again after the team or settings change. */
  reload: () => Promise<void>;
}

interface Props {
  /** Page content. Only rendered once the visitor is signed in and has a company name. */
  children: (account: HireAccount) => React.ReactNode;
}

/**
 * Wraps the dashboard: signed-out visitors go to sign in, then their company workspace loads.
 * Anyone without one gets a new workspace, named from sign-up or, for Google sign-ups and student logins, asked for here.
 */
export const HireAccountGate: React.FC<Props> = ({ children }) => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [workspace, setWorkspace] = useState<Workspace | null | undefined>(undefined);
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
      else setUser(session.user);
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [navigate]);

  const userId = user?.id;
  const signUpName = user?.user_metadata?.account_type === "company" ? (user.user_metadata.company_name as string | undefined)?.trim() : undefined;
  const reload = useCallback(async () => {
    try { setWorkspace(await hireTeamService.workspace(signUpName)); setError(null); }
    catch (e: any) { setError(e.message); }
  }, [signUpName]);
  useEffect(() => { if (userId) void reload(); }, [userId, reload]);

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/hire", { replace: true });
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try { setWorkspace(await hireTeamService.workspace(company.trim())); }
    catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  if (user && workspace === undefined && error) {
    return <Frame onSignOut={signOut}><div className="mx-auto max-w-md space-y-4 px-5 py-16 text-center"><ErrorNote>{error}</ErrorNote><button type="button" onClick={reload} className={SECONDARY}>Try again</button></div></Frame>;
  }
  if (!user || workspace === undefined) return <VokeLoader message="Loading your account..." />;

  if (!workspace) {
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
    <Frame workspace={workspace} email={user.email ?? undefined} onSignOut={signOut}>
      {children({
        user, companyName: workspace.company.name, displayName: workspace.me.name, ...workspace,
        canRecruit: workspace.me.role === "admin" || workspace.me.role === "recruiter", reload,
      })}
    </Frame>
  );
};

const Frame: React.FC<{ workspace?: Workspace; email?: string; onSignOut: () => void; children: React.ReactNode }> = ({
  workspace, email, onSignOut, children,
}) => {
  const { pathname, search } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const counts = useWorkspaceCounts(!!workspace);
  useEffect(() => setMenuOpen(false), [pathname, search]);

  // Still being asked for the company name: nothing to navigate to yet.
  if (!workspace) {
    return (
      <div className="min-h-screen bg-[#f8faf9] font-sans text-zinc-900 antialiased">
        <div className="flex justify-end p-4"><button type="button" onClick={onSignOut} className="text-sm font-medium text-zinc-600 hover:text-zinc-900">Sign out</button></div>
        <main>{children}</main>
      </div>
    );
  }

  const sidebar = <HireSidebar workspace={workspace} email={email} counts={counts} onSignOut={onSignOut} />;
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
        <span className="truncate font-semibold">{workspace.company.name}</span>
      </header>
      <main>{children}</main>
    </div>
  );
};
