import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { ErrorNote, PublicShell, Spinner } from "@/components/hire/dashboard/ui";
import { EMPLOYMENT_TYPES, WORK_MODES, publicJobUrl } from "@/services/hireJobsService";
import { Careers as Page, hireTeamService } from "@/services/hireTeamService";

/** A company's public page with every open role. */
const Careers: React.FC = () => {
  const { slug = "" } = useParams();
  const [page, setPage] = useState<Page | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { hireTeamService.careers(slug).then(setPage).catch((e: Error) => { setError(e.message); setPage(null); }); }, [slug]);

  if (page === undefined) return <PublicShell><Spinner /></PublicShell>;
  if (page === null) {
    return <PublicShell><SEO title="Careers | Voke" description="Open roles." robots="noindex, nofollow" />{error ? <ErrorNote>{error}</ErrorNote> : <h1 className="text-center font-serif text-3xl tracking-tight">This careers page doesn't exist</h1>}</PublicShell>;
  }
  return (
    <PublicShell>
      <SEO title={`Careers at ${page.company}`} description={`Open roles at ${page.company}. Apply online.`} canonicalPath={`/careers/${slug}`} robots={page.jobs.length ? "index, follow" : "noindex, follow"} />
      <p className="text-sm font-semibold text-[#0F6B38]">{page.company}</p>
      <h1 className="mt-1 font-serif text-5xl tracking-tight">Work with us</h1>
      {page.jobs.length === 0 ? <p className="mt-6 text-zinc-600">No open roles right now. Check back later.</p> : (
        <ul className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200">
          {page.jobs.map((j) => (
            <li key={j.public_id}><a href={`${publicJobUrl(j.title, j.public_id)}?src=careers`} className="group flex items-center justify-between gap-4 py-5">
              <span><span className="block text-lg font-semibold group-hover:underline">{j.title}</span>
                <span className="text-sm text-zinc-600">{[j.department, j.location, WORK_MODES.find((w) => w.value === j.work_mode)?.label, EMPLOYMENT_TYPES.find((t) => t.value === j.employment_type)?.label].filter(Boolean).join(" · ")}</span></span>
              <span className="shrink-0 text-sm font-semibold text-[#0F6B38]">View role</span>
            </a></li>
          ))}
        </ul>
      )}
    </PublicShell>
  );
};

export default Careers;
