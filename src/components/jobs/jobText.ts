export interface JobPosting {
  id: string;
  title: string;
  company: string;
  description: string;
  salary_range: string | null;
  location: string;
  remote_ok: boolean;
  experience_level: string;
  skills_required: string[];
  application_url: string | null;
  source?: string;
  posted_date?: string;
}

export interface JobRecommendation {
  id: string;
  job_posting_id: string;
  match_score: number;
  match_reasons: string[];
  skill_gaps: Array<{ skill: string; priority: string; estimated_time: string }>;
  status: string;
  job_postings: JobPosting;
}

export const LEVEL_LABELS: Record<string, string> = { entry: "Entry level", mid: "Mid level", senior: "Senior" };

export function decode(value: unknown): string {
  if (!value) return "";
  return String(value)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

/** Job boards send descriptions as HTML. This keeps the paragraphs and bullets as plain text. */
export function toPlainText(html: unknown): string {
  return decode(
    decode(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/(p|h[1-6]|ul|ol)>/gi, "\n\n")
      .replace(/<br\s*\/?>|<\/div>/gi, "\n")
      .replace(/<\/?[a-z][^>]*>/gi, "")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/•\s*\n+/g, "• ")
    .replace(/\n+(?=• )/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Adds the thousands separators job boards leave out: $90000 becomes $90,000. */
export const formatSalary = (salary: unknown) => decode(salary).replace(/\d{4,}/g, (n) => Number(n).toLocaleString("en-US"));

export function timeAgo(date?: string) {
  if (!date) return "";
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 864e5);
  if (Number.isNaN(days)) return "";
  if (days < 1) return "Today";
  if (days < 7) return `${days}d ago`;
  if (days < 60) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}
