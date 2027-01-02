import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Briefcase, Globe, Home, LogOut, Plus, Settings, UserPlus, Users } from "lucide-react";
import type { WorkspaceCounts } from "@/services/hireJobsService";
import { Workspace, roleLabel } from "@/services/hireTeamService";

const JOB_FILTERS = [
  { status: "open", label: "Open" }, { status: "draft", label: "Drafts" }, { status: "closed", label: "Closed" },
] as const;

const Count: React.FC<{ n?: number; strong?: boolean }> = ({ n, strong }) =>
  n ? <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${strong ? "bg-[#0F6B38] text-white" : "bg-zinc-100 text-zinc-600"}`}>{n}</span> : null;

const row = (active: boolean) =>
  `flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium ${active ? "bg-emerald-50 text-[#0F6B38]" : "text-zinc-700 hover:bg-zinc-100"}`;

interface Props { workspace: Workspace; email?: string; counts: WorkspaceCounts | null; onSignOut: () => void }

export const HireSidebar: React.FC<Props> = ({ workspace, email, counts, onSignOut }) => {
  const { pathname, search } = useLocation();
  const onJobs = pathname === "/hire/workspace";
  const status = onJobs ? new URLSearchParams(search).get("status") : null;
  const { me, company } = workspace;
  const interviewer = me.role === "interviewer";
  const link = (path: string, label: string, Icon: typeof Home, count?: React.ReactNode) => {
    const active = pathname.endsWith(`/${path}`);
    return <Link to={`/hire/workspace/${path}`} aria-current={active ? "page" : undefined} className={row(active)}><Icon className="h-4 w-4" />{label}{count}</Link>;
  };
  const total = counts ? counts.open + counts.draft + counts.closed : undefined;

  return (
    <div className="flex h-full flex-col bg-white font-sans text-zinc-900">
      <Link to="/hire/workspace" className="flex h-16 shrink-0 items-center gap-2 px-4">
        <img src="/images/voke_logo_nav.png" alt="" width={30} height={30} className="-mx-1 h-9 w-auto object-contain" />
        <span className="text-lg font-extrabold tracking-tight">Voke</span>
        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-[#0F6B38]">for Companies</span>
      </Link>

      <nav aria-label="Workspace" className="flex-1 overflow-y-auto px-3 pb-4">
        {(me.role === "admin" || me.role === "recruiter") && <Link to="/hire/workspace/jobs/new" className="mb-4 mt-1 flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0F6B38] text-sm font-semibold text-white hover:bg-[#0B572D]">
          <Plus className="h-4 w-4" />New job
        </Link>}
        <ul className="space-y-0.5">
          <li>{link("home", "Home", Home)}</li>
          {!interviewer && <li>
            <Link to="/hire/workspace" aria-current={onJobs && !status ? "page" : undefined} className={row(onJobs && !status)}>
              <Briefcase className="h-4 w-4" />All jobs<Count n={total} />
            </Link>
            <ul className="ml-5 mt-0.5 space-y-0.5 border-l border-zinc-200 pl-2">
              {JOB_FILTERS.map((f) => (
                <li key={f.status}>
                  <Link to={`/hire/workspace?status=${f.status}`} aria-current={status === f.status ? "page" : undefined} className={row(status === f.status)}>
                    {f.label}<Count n={counts?.[f.status]} />
                  </Link>
                </li>
              ))}
            </ul>
          </li>}
          <li className={interviewer ? "" : "pt-2"}>
            {link("applicants", "Candidates", Users, <>{counts?.newApplicants ? <span className="sr-only">, new:</span> : null}<Count n={counts?.newApplicants} strong /></>)}
          </li>
          <li>{link("team", "Team", UserPlus)}</li>
          <li>{link("settings", "Settings", Settings)}</li>
          {!interviewer && <li><a href={`/careers/${company.slug}`} target="_blank" rel="noreferrer" className={row(false)}><Globe className="h-4 w-4" />Careers page</a></li>}
        </ul>
      </nav>

      <div className="shrink-0 border-t border-zinc-200 p-3">
        <div className="px-3 pb-2 leading-tight">
          <p className="truncate text-sm font-semibold">{company.name}</p>
          <p className="truncate text-xs text-zinc-500">{me.name} · {roleLabel(me.role)}</p>
          {email && <p className="truncate text-xs text-zinc-500">{email}</p>}
        </div>
        <button type="button" onClick={onSignOut} className={`${row(false)} w-full`}><LogOut className="h-4 w-4" />Sign out</button>
      </div>
    </div>
  );
};
