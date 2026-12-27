/** How well a job fits someone, worked out only from their target role and resume skills. */
export interface JobMatch {
  level: "strong" | "possible" | "none";
  /** For sorting, from 0 to 1. */
  rank: number;
  matchesRole: boolean;
  have: string[];
  missing: string[];
}

const SENIORITY = new Set(["senior", "sr", "junior", "jr", "lead", "staff", "principal", "intern", "remote", "and", "the", "of", "for", "ii", "iii"]);
/** Words found in most tech titles, which say little on their own. */
const COMMON = new Set(["engineer", "software"]);

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/full[\s-]?stack/g, "fullstack")
    .replace(/front[\s-]?end/g, "frontend")
    .replace(/back[\s-]?end/g, "backend")
    .replace(/\b(developer|programmer|engineering|sde)\b/g, "engineer")
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 1 && !SENIORITY.has(w));

const skillKey = (skill: string) => skill.toLowerCase().replace(/\.?js\b/g, "").replace(/[^a-z0-9+#]/g, "");

/** How much of the target role appears in the job title, from 0 to 1. */
function roleOverlap(title: string, targetRole: string) {
  const wanted = [...new Set(words(targetRole))];
  if (!wanted.length) return 0;
  const found = new Set(words(title));
  const weight = (w: string) => (COMMON.has(w) ? 1 : 2);
  const total = wanted.reduce((sum, w) => sum + weight(w), 0);
  return wanted.reduce((sum, w) => sum + (found.has(w) ? weight(w) : 0), 0) / total;
}

export function matchJob(title: string, jobSkills: string[], targetRole: string, mySkills: string[]): JobMatch {
  const mine = new Set(mySkills.map(skillKey).filter(Boolean));
  const have = jobSkills.filter((s) => mine.has(skillKey(s)));
  const missing = jobSkills.filter((s) => !mine.has(skillKey(s)));
  const role = roleOverlap(title, targetRole);
  const skills = jobSkills.length ? have.length / jobSkills.length : 0;

  const matchesRole = role >= 0.6;
  const level = matchesRole || (have.length >= 2 && skills >= 0.5) ? "strong" : role >= 0.3 || have.length > 0 ? "possible" : "none";
  return { level, rank: role * 0.6 + skills * 0.4, matchesRole, have, missing };
}
