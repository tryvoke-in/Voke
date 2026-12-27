import { Bookmark } from "lucide-react";
import { cn } from "@/lib/utils";
import type { JobMatch } from "@/lib/jobMatch";
import { CompanyLogo } from "./CompanyLogo";
import { decode, timeAgo, type JobRecommendation } from "./jobText";

interface JobRowProps {
  rec: JobRecommendation;
  match: JobMatch;
  isSelected: boolean;
  onSelect: () => void;
}

/** One job in the list. Everything else about it lives in the details. */
export function JobRow({ rec, match, isSelected, onSelect }: JobRowProps) {
  const job = rec.job_postings;
  const company = decode(job?.company);
  const posted = timeAgo(job?.posted_date);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isSelected || undefined}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3.5 rounded-2xl border p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#0F6B38] dark:focus-visible:ring-emerald-400",
        isSelected ? "border-border bg-card shadow-sm" : "border-transparent hover:bg-muted/60"
      )}
    >
      <CompanyLogo company={company} className="h-11 w-11 text-base" />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{decode(job?.title)}</span>
          {rec.status === "saved" && (
            <Bookmark aria-label="Saved" className="mt-0.5 h-4 w-4 shrink-0 fill-current text-[#0F6B38] dark:text-emerald-400" />
          )}
        </span>
        <span className="mt-0.5 block truncate text-sm text-muted-foreground">
          {[company, decode(job?.location) || "Remote"].filter(Boolean).join(", ")}
        </span>
        <span className="mt-2 flex items-center justify-between gap-3 text-[13px]">
          <span className={cn("font-medium", match.level === "strong" ? "text-[#0F6B38] dark:text-emerald-400" : "text-muted-foreground")}>
            {match.level === "strong" ? "Strong match" : match.level === "possible" ? "Possible match" : ""}
          </span>
          <span className="shrink-0 text-muted-foreground">{posted}</span>
        </span>
      </span>
    </button>
  );
}
