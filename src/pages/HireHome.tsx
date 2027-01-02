import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AtSign, CalendarClock, CheckCircle2, FileSignature } from "lucide-react";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";
import { CARD, ErrorNote, Spinner, dayTime, rupees } from "@/components/hire/dashboard/ui";
import { Home, hireTeamService } from "@/services/hireTeamService";

const STAGE_COLUMNS = [["new", "New"], ["shortlisted", "Shortlisted"], ["interview", "Interview"], ["offer", "Offer"], ["hired", "Hired"]] as const;

/** What is waiting for this person, and where each open role stands. */
const HireHome: React.FC = () => {
  const { me } = useHireAccount();
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => void hireTeamService.home().then(setHome).catch((e: Error) => setError(e.message));
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);

  if (error) return <div className="mx-auto max-w-xl px-5 py-20"><ErrorNote>{error}</ErrorNote></div>;
  if (!home) return <Spinner />;

  const now = Date.now();
  const tasks = [
    ...home.approvals.map((a) => ({ id: a.application_id, tab: "offer", Icon: FileSignature, title: `Approve the offer for ${a.candidate}`, detail: `${a.job} · ${rupees(a.ctc)} a year` })),
    ...home.interviews.map((i) => {
      const over = new Date(i.starts_at).getTime() + i.duration_min * 60_000 < now;
      return { id: i.application_id, tab: "interviews", Icon: CalendarClock, title: over ? `Score ${i.candidate}` : `Interview ${i.candidate}`, detail: `${i.round} · ${i.job} · ${dayTime(i.starts_at)}` };
    }),
    ...home.mentions.map((m) => ({ id: m.application_id, tab: "notes", Icon: AtSign, title: `${m.author} mentioned you about ${m.candidate}`, detail: m.body })),
  ];

  return (
    <div className="mx-auto max-w-[1120px] space-y-6 px-5 py-8 sm:px-8">
      <WorkspaceSEO title="Home" />
      <h1 className="font-serif text-4xl tracking-tight">Hello, {me.name.split(" ")[0]}</h1>

      <section>
        <h2 className="font-semibold">Waiting for you</h2>
        {tasks.length === 0 ? (
          <p className={`${CARD} mt-3 flex items-center gap-2 text-sm text-zinc-600`}><CheckCircle2 className="h-4 w-4 text-[#0F6B38]" />Nothing right now. Approvals, interviews and mentions show up here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            {tasks.map((t, i) => (
              <li key={i}>
                <Link to={`/hire/workspace/candidates/${t.id}?tab=${t.tab}`} className="flex items-center gap-3 p-4 hover:bg-zinc-50">
                  <t.Icon className="h-5 w-5 shrink-0 text-[#0F6B38]" />
                  <span className="min-w-0"><span className="block truncate font-medium">{t.title}</span><span className="block truncate text-sm text-zinc-600">{t.detail}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {home.funnel.length > 0 && (
        <section>
          <h2 className="font-semibold">Open roles</h2>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-zinc-500"><tr><th scope="col" className="px-5 py-3 font-medium">Role</th>{STAGE_COLUMNS.map(([k, label]) => <th key={k} scope="col" className="px-3 py-3 text-right font-medium">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-zinc-100 border-t border-zinc-100">
                {home.funnel.map((f) => (
                  <tr key={f.job_id}>
                    <th scope="row" className="px-5 py-3 text-left font-medium"><Link to={`/hire/workspace/jobs/${f.job_id}?tab=applicants`} className="hover:underline">{f.title}</Link></th>
                    {STAGE_COLUMNS.map(([k]) => <td key={k} className={`px-3 py-3 text-right tabular-nums last:pr-5 ${f[k] ? "" : "text-zinc-400"}`}>{f[k]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {home.sources.length > 0 && (
        <section>
          <h2 className="font-semibold">Where candidates come from</h2>
          <ul className="mt-3 divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white text-sm">
            {home.sources.map((s) => (
              <li key={s.source} className="flex justify-between gap-4 px-5 py-3">
                <span className="font-medium first-letter:uppercase">{s.source === "direct" ? "Job page, no tagged link" : s.source}</span>
                <span className="tabular-nums text-zinc-600">{s.total} applied, {s.hired} hired</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default HireHome;
