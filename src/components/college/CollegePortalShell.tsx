import { ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Building2, Calendar, LogOut, Menu, Users } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/ThemeToggle";
import { College, collegeService } from "@/services/collegeService";
import { cn } from "@/lib/utils";

export type CollegePortalSection = "students" | "drives" | "interviews" | "analytics" | "profile";

interface CollegePortalShellProps {
  college: College | null;
  active: CollegePortalSection;
  /** Text shown in the top bar, next to the page actions. */
  title: ReactNode;
  counts?: { students: number; drives: number };
  /** Page-level buttons, placed before the theme toggle. */
  actions?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS = [
  { id: "students", label: "Registered Students", icon: Users },
  { id: "drives", label: "Scheduled Interviews", icon: Calendar },
  { id: "interviews", label: "Human Interviews", icon: Users },
  { id: "analytics", label: "Placement Analytics", icon: BarChart3 },
  { id: "profile", label: "College Profile", icon: Building2 },
] as const;

const DASHBOARD_PATH = "/college/dashboard";

export const CollegePortalShell = ({
  college,
  active,
  title,
  counts,
  actions,
  children,
}: CollegePortalShellProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const hrefFor = (id: CollegePortalSection) => {
    if (id === "profile") return "/college/profile";
    // Keep ?college=… while moving between dashboard sections
    const params = new URLSearchParams(location.pathname === DASHBOARD_PATH ? location.search : "");
    params.set("tab", id);
    return `${DASHBOARD_PATH}?${params.toString()}`;
  };

  const handleSignOut = () => {
    collegeService.clearCollegeSession();
    toast.info("Logged out from College Admin Portal.");
    navigate("/college/auth", { replace: true });
  };

  const initials = (college?.adminName || college?.name || "U")
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col">
      <button
        type="button"
        onClick={() => navigate("/")}
        className="flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <img src="/images/voke_logo.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
        <span className="min-w-0 leading-tight">
          <span className="block text-base font-bold tracking-tight">Voke</span>
          <span className="block truncate text-[11px] font-medium text-muted-foreground">
            {college?.shortName} Placement & Training Cell
          </span>
        </span>
      </button>

      <nav aria-label="College portal" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          const count = id === "students" ? counts?.students : id === "drives" ? counts?.drives : undefined;
          return (
            <Link
              key={id}
              to={hrefFor(id)}
              onClick={() => setMobileNavOpen(false)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-muted font-semibold text-foreground"
                  : "font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", isActive && "text-voke-700 dark:text-voke-300")} />
              <span className="flex-1 truncate">{label}</span>
              {count !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] tabular-nums",
                    isActive ? "border border-input bg-white dark:bg-background" : "bg-muted text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* The localhost-only dev widget floats over this corner, so leave it room in development */}
      <div className={cn("shrink-0 space-y-3 border-t border-border p-4", import.meta.env.DEV && "pb-20")}>
        <div className="flex items-center gap-2.5 px-1">
          <Avatar className="h-8 w-8">
            <AvatarImage src={college?.logoUrl} alt="" className="object-cover" />
            <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs font-semibold" title={college?.adminEmail}>
              {college?.adminName}
            </p>
            <p className="truncate text-[11px] text-muted-foreground" title={college?.name}>
              {college?.name}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleSignOut}
          title="Sign out of College Portal"
          className="h-8 w-full justify-start rounded-lg bg-white px-3 text-xs dark:bg-transparent"
        >
          <LogOut className="!size-3.5 text-muted-foreground" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="college-portal min-h-screen bg-background font-sans text-foreground antialiased selection:bg-voke-700/15">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border bg-card lg:block">{sidebar}</aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="college-portal w-72 border-border bg-card p-0 text-foreground">
          <SheetTitle className="sr-only">College portal menu</SheetTitle>
          <SheetDescription className="sr-only">Navigate between sections of the portal</SheetDescription>
          {sidebar}
        </SheetContent>
      </Sheet>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="-ml-2 shrink-0 lg:hidden"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
              >
                <Menu />
              </Button>
              <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                {typeof title === "string" ? (
                  <>
                    <span className="hidden sm:inline">College Portal</span>
                    <span className="hidden sm:inline">/</span>
                    <span className="truncate font-semibold text-foreground">{title}</span>
                  </>
                ) : (
                  title
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {actions}
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-7 pb-24 sm:px-8">{children}</main>
      </div>
    </div>
  );
};
