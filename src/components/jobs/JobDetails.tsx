import { Link } from "react-router-dom";
import { ArrowUpRight, Bookmark, Check, Map as MapIcon, Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import type { JobMatch } from "@/lib/jobMatch";
import { CompanyLogo } from "./CompanyLogo";
import { decode, formatSalary, LEVEL_LABELS, timeAgo, toPlainText, type JobRecommendation } from "./jobText";

interface JobDetailsProps {
  rec: JobRecommendation;
  match: JobMatch;
  targetRole: string;
  /** False when no resume skills are known, so nothing can be compared. */
  knowsSkills: boolean;
  onToggleSave: () => void;
  onPractise: () => void;
  onRoadmap: () => void;
}

const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-card dark:focus-visible:ring-emerald-400";
const SECONDARY = cn(
  "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted",
  FOCUS
);

/** Everything about the chosen job, and what to do with it. */
export function JobDetails({ rec, match, targetRole, knowsSkills, onToggleSave, onPractise, onRoadmap }: JobDetailsProps) {
  const job = rec.job_postings;
  const company = decode(job?.company);
  const isSaved = rec.status === "saved";
  const skills = [...match.have, ...match.missing];
  const posted = timeAgo(job?.posted_date);
  const facts = [
    decode(job?.location) || "Remote",
    LEVEL_LABELS[job?.experience_level],
    formatSalary(job?.salary_range),
    posted && `Posted ${posted.toLowerCase()}`,
  ].filter(Boolean);

  return (
    <article className="p-5 sm:p-8">
      <div className="flex items-start gap-4">
        <CompanyLogo company={company} className="h-14 w-14 text-xl" />
        <div className="min-w-0 flex-1 pr-8 lg:pr-0">
          <h2 className="text-balance text-xl font-bold leading-tight tracking-tight text-foreground sm:text-2xl">{decode(job?.title)}</h2>
          <p className="mt-1 text-base font-medium text-foreground/85">{company}</p>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        {facts.map((fact) => <li key={fact}>{fact}</li>)}
      </ul>

      <div className="mt-6 flex flex-wrap gap-2.5">
        {job?.application_url && (
          <a
            href={job.application_url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("flex h-11 flex-[1_1_100%] items-center justify-center gap-2 rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0B572D] sm:flex-none", FOCUS)}
          >
            Apply <ArrowUpRight className="h-4 w-4" />
          </a>
        )}
        <button type="button" onClick={onPractise} className={cn(SECONDARY, "flex-1 sm:flex-none")}>
          <Mic className="h-4 w-4" /> Practise
        </button>
        <button type="button" onClick={onRoadmap} className={cn(SECONDARY, "flex-1 sm:flex-none")}>
          <MapIcon className="h-4 w-4" /> Prep plan
        </button>
        <button
          type="button"
          onClick={onToggleSave}
          aria-pressed={isSaved}
          aria-label={isSaved ? "Remove from saved" : "Save job"}
          title={isSaved ? "Remove from saved" : "Save job"}
          className={cn(SECONDARY, "w-11 px-0", isSaved && "text-[#0F6B38] dark:text-emerald-400")}
        >
          <Bookmark className={cn("h-[18px] w-[18px]", isSaved && "fill-current")} />
        </button>
      </div>

      {(skills.length > 0 || match.matchesRole) && (
        <section className="mt-8">
          <h3 className="text-base font-semibold text-foreground">How you match</h3>
          <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">
            {[
              match.matchesRole && `The title fits your target role, ${targetRole}.`,
              knowsSkills && skills.length > 0 && `Your resume shows ${match.have.length} of the ${skills.length} skills listed.`,
            ].filter(Boolean).join(" ")}
            {!knowsSkills && skills.length > 0 && (
              <>
                {match.matchesRole && " "}
                <Link to="/profile" className={cn("rounded font-medium text-foreground underline underline-offset-4 hover:no-underline", FOCUS)}>
                  Add your resume
                </Link>{" "}
                to see which of these skills you already have.
              </>
            )}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {skills.map((skill, i) => {
              const has = i < match.have.length;
              return (
                <li
                  key={`${skill}-${i}`}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm",
                    has ? "bg-[#0F6B38]/10 font-medium text-[#0F6B38] dark:bg-emerald-400/10 dark:text-emerald-300" : "bg-muted text-foreground/80"
                  )}
                >
                  {has && <Check aria-label="You have this" className="h-3.5 w-3.5" strokeWidth={2.5} />}
                  {skill}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h3 className="text-base font-semibold text-foreground">About the job</h3>
        <p className="mt-2 max-w-[70ch] whitespace-pre-line break-words text-[15px] leading-relaxed text-foreground/80">
          {toPlainText(job?.description) || "The full description is on the application page."}
        </p>
      </section>
    </article>
  );
}
