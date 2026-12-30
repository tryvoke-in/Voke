import { ReactNode, useEffect, useState } from "react";
import {
  Award, Code2, GraduationCap, LayoutDashboard, LogOut, MapPin, Megaphone, Menu,
  Settings, Star, TrendingUp, Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    label: null,
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard, hint: "How Voke is doing today" },
      { id: "analytics", label: "Analytics", icon: TrendingUp, hint: "Visits, sign-ups and interviews" },
    ],
  },
  {
    label: "People",
    items: [
      { id: "users", label: "Users", icon: Users, hint: "Everyone who has signed up" },
      { id: "colleges", label: "Partner colleges", icon: GraduationCap, hint: "Campuses, their domains and admins" },
      { id: "feedback", label: "Interview feedback", icon: Star, hint: "What students said after interviews" },
    ],
  },
  {
    label: "Growth",
    items: [
      { id: "ambassadors", label: "Campus ambassadors", icon: Award, hint: "Referral links, sign-ups and payouts" },
      { id: "campaigns", label: "Influencer campaigns", icon: Megaphone, hint: "Creator links and what they bring in" },
    ],
  },
  {
    label: "Manage",
    items: [
      { id: "challenges", label: "Daily challenges", icon: Code2, hint: "The coding question of the day" },
      { id: "locations", label: "Job locations", icon: MapPin, hint: "Places we watch for jobs" },
      { id: "settings", label: "Settings", icon: Settings, hint: "Platform and security options" },
    ],
  },
];

/** Voke's cream and deep green, from index.css. Set on <body> so dialogs and menus get it too. */
export const useAdminPalette = () => {
  useEffect(() => {
    document.body.classList.add("admin-portal");
    return () => document.body.classList.remove("admin-portal");
  }, []);
};

/** The open section lives in the address, so refresh and back keep it. */
export const adminTabPath = (tab: string) => (tab === "overview" ? "/admin" : `/admin?tab=${tab}`);
export const isAdminTab = (tab: string | null) => NAV_GROUPS.some((g) => g.items.some((i) => i.id === tab));

interface AdminShellProps {
  active: string;
  onSelect: (id: string) => void;
  onLogout: () => void;
  email?: string;
  /** Page heading. Defaults to the active section's name. */
  title?: ReactNode;
  /** Header controls, placed before the theme toggle. */
  actions?: ReactNode;
  children: ReactNode;
}

export const AdminShell = ({ active, onSelect, onLogout, email, title, actions, children }: AdminShellProps) => {
  useAdminPalette();
  const [menuOpen, setMenuOpen] = useState(false);
  const current = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === active);

  const sidebar = (
    <div className="flex h-full flex-col bg-white text-foreground dark:bg-card">
      <div className="flex h-[72px] shrink-0 items-center gap-1.5 px-5">
        <img src="/images/voke_logo.png" alt="" className="h-12 w-12 object-contain" />
        <span className="text-2xl font-bold tracking-tight">Voke</span>
        <span className="ml-1.5 rounded-full bg-voke-100 px-2 py-0.5 text-[11px] font-semibold text-voke-700 dark:bg-emerald-500/15 dark:text-emerald-300">Admin</span>
      </div>

      <nav aria-label="Admin" className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map((group, index) => (
          <div key={group.label ?? index} className="space-y-0.5">
            {group.label && <p className="px-3 pb-1.5 text-xs font-semibold text-muted-foreground">{group.label}</p>}
            {group.items.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={active === id ? "page" : undefined}
                onClick={() => { setMenuOpen(false); onSelect(id); }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active === id
                    ? "bg-voke-700 font-semibold text-white dark:bg-emerald-500/15 dark:text-emerald-200"
                    : "font-medium text-muted-foreground hover:bg-voke-50 hover:text-foreground dark:hover:bg-muted",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>

      {/* The localhost-only dev widget floats over this corner, so leave it room in development */}
      <div className={cn("flex shrink-0 items-center gap-2 border-t border-border p-4", import.meta.env.DEV && "pb-20")}>
        <p className="min-w-0 flex-1 truncate px-1 text-xs text-muted-foreground" title={email}>{email}</p>
        <Button variant="ghost" size="icon" onClick={onLogout} aria-label="Sign out" title="Sign out" className="h-9 w-9 shrink-0 rounded-full text-red-500 hover:bg-red-500/10 hover:text-red-600">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  return (
    <div className="admin-canvas min-h-screen bg-background font-sans text-foreground antialiased">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border lg:block">{sidebar}</aside>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 border-border bg-white p-0 dark:bg-card">
          <SheetTitle className="sr-only">Admin menu</SheetTitle>
          <SheetDescription className="sr-only">Move between admin sections</SheetDescription>
          {sidebar}
        </SheetContent>
      </Sheet>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-border bg-white/85 backdrop-blur-xl dark:bg-card/85">
          <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-3 h-[72px] px-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <Button variant="ghost" size="icon" className="-ml-2 shrink-0 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
                <Menu />
              </Button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold leading-tight tracking-tight">{title ?? current?.label}</h1>
                {!title && current && <p className="hidden truncate text-[13px] text-muted-foreground sm:block">{current.hint}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {actions}
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[88rem] px-4 pb-24 pt-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
};
