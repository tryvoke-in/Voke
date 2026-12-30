import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Code2, CreditCard, Database, ExternalLink, Github, RefreshCw, Sparkles, Volume2, Zap, LucideIcon } from "lucide-react";
import { TONES } from "@/components/admin/AdminStat";
import type { KeyCheck, KeyStatus, useApiHealth } from "@/hooks/useApiHealth";
import { cn } from "@/lib/utils";

const SECRETS_URL = "https://supabase.com/dashboard/project/qjytxvnszdfzvrlzcbzy/functions/secrets";

/** What each service does in Voke, and where a new key is made. */
const SERVICES: { id: string; name: string; use: string; icon: LucideIcon; tone: keyof typeof TONES; newKey: string; note?: string }[] = [
  { id: "gemini", name: "Google Gemini", use: "Interview questions, answers and scoring", icon: Sparkles, tone: "blue", newKey: "https://aistudio.google.com/apikey", note: "Google does not say how many requests are left. Keys made in the same Google project share one limit." },
  { id: "groq", name: "Groq", use: "Backup for Gemini, speech to text and resumes", icon: Zap, tone: "amber", newKey: "https://console.groq.com/keys", note: "Keys from the same Groq account share one limit." },
  { id: "rime", name: "Rime", use: "AI voice in college interviews", icon: Volume2, tone: "purple", newKey: "https://app.rime.ai/tokens" },
  { id: "deepgram", name: "Deepgram", use: "AI voice in college interviews", icon: Volume2, tone: "purple", newKey: "https://console.deepgram.com" },
  { id: "speechify", name: "Speechify", use: "AI voice in college interviews", icon: Volume2, tone: "purple", newKey: "https://platform.speechify.ai" },
  { id: "compiler", name: "Online Compiler", use: "Runs students' code", icon: Code2, tone: "green", newKey: "https://onlinecompiler.io" },
  { id: "github", name: "GitHub", use: "Reads students' GitHub projects", icon: Github, tone: "blue", newKey: "https://github.com/settings/tokens" },
  { id: "razorpay", name: "Razorpay", use: "Payments", icon: CreditCard, tone: "green", newKey: "https://dashboard.razorpay.com/app/keys", note: "Making a new Razorpay key gives you a new ID and a new secret. Replace both." },
  { id: "upstash", name: "Upstash Redis", use: "Shares the load between keys", icon: Database, tone: "green", newKey: "https://console.upstash.com" },
];

const LABEL: Record<KeyStatus, string> = {
  ok: "Working", limited: "Limit reached", no_credit: "Out of credit", rejected: "Replace key", missing: "Not set up", unknown: "Not sure",
};
const PILL: Record<KeyStatus, string> = {
  ok: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  limited: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  no_credit: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  rejected: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  missing: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  unknown: "bg-muted text-muted-foreground",
};
const URGENCY: KeyStatus[] = ["rejected", "no_credit", "missing", "limited", "unknown", "ok"];

export const formatLeft = (left: NonNullable<KeyCheck["left"]>) =>
  left.unit === "usd"
    ? `$${left.value.toFixed(2)} left`
    : `${left.value.toLocaleString("en-IN")}${left.total ? ` of ${left.total.toLocaleString("en-IN")}` : ""} ${left.unit.replace("requests", "requests left")}`;

const Pill = ({ status, children }: { status: KeyStatus; children: React.ReactNode }) => (
  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", PILL[status])}>{children}</span>
);

export const ApiKeysCard = ({ health, error, checking, check }: ReturnType<typeof useApiHealth>) => {
  const [open, setOpen] = useState<string | null>(null);

  const rows = SERVICES.map((s) => {
    const keys = (health?.keys || []).filter((k) => k.service === s.id);
    const worst = URGENCY.find((u) => keys.some((k) => k.status === u)) || "unknown";
    return { ...s, keys, worst, working: keys.filter((k) => k.status === "ok").length };
  })
    .filter((s) => s.keys.length)
    .sort((a, b) => URGENCY.indexOf(a.worst) - URGENCY.indexOf(b.worst));
  const problems = (health?.keys || []).filter((k) => k.status !== "ok").length;

  return (
    <section id="api-keys" className="admin-card scroll-mt-24 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
        <div>
          <h2 className="text-base font-bold">API keys</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground" role="status">
            {health && (problems
              ? <AlertTriangle className="h-4 w-4 text-amber-600" />
              : <CheckCircle2 className="h-4 w-4 text-emerald-600" />)}
            {!health
              ? error || "Checking every key…"
              : `${problems ? `${problems} of ${health.keys.length} keys need a look` : `All ${health.keys.length} keys are working`} · checked at ${new Date(health.checkedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`}
          </p>
          {health && error && <p className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>}
        </div>
        <button type="button" onClick={check} disabled={checking} className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-60">
          <RefreshCw className={cn("h-4 w-4", checking && "animate-spin")} />
          {checking ? "Checking" : "Check now"}
        </button>
      </div>

      <ul className="divide-y divide-border border-t border-border empty:hidden">
        {rows.map((s) => {
          const isOpen = open === s.id;
          const several = s.keys.length > 1;
          const left = !several && s.keys[0].left;
          return (
            <li key={s.id}>
              <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-6 py-3.5 text-left hover:bg-muted/50">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", TONES[s.tone])}><s.icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{s.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{s.use}</span>
                </span>
                {left && <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">{formatLeft(left)}</span>}
                <Pill status={several && s.working ? (s.working === s.keys.length ? "ok" : "limited") : s.worst}>
                  {several ? `${s.working} of ${s.keys.length} working` : LABEL[s.worst]}
                </Pill>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
              </button>

              {isOpen && (
                <div className="space-y-4 px-6 pb-5 sm:pl-[76px]">
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {s.keys.map((k, i) => (
                      <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                        <div className="min-w-0">
                          <p className="break-all text-sm font-semibold">{k.secrets.join(", ")}</p>
                          <p className="text-xs text-muted-foreground">
                            {[k.position && `Key ${k.position}`, k.ending && `ends in ${k.ending}`, k.message, k.left && formatLeft(k.left)].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <Pill status={k.status}>{LABEL[k.status]}</Pill>
                      </li>
                    ))}
                  </ul>
                  <div className="text-sm text-muted-foreground">
                    <p className="font-semibold text-foreground">To replace a key</p>
                    <ol className="mt-1 list-decimal space-y-1 pl-5">
                      <li><a href={s.newKey} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">Make a new key at {s.name} <ExternalLink className="inline h-3 w-3" /></a></li>
                      <li>
                        <a href={SECRETS_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">Open Supabase secrets <ExternalLink className="inline h-3 w-3" /></a>{" "}
                        and save it under the name shown above.
                        {s.keys.some((k) => k.position) && " Where it says “Key 2 of 5”, that secret holds several keys. Supabase hides the old value, so paste the whole list again with commas between keys."}
                      </li>
                      <li>Come back and press Check now. Nothing needs to be deployed again.</li>
                    </ol>
                    {s.note && <p className="mt-2 text-xs">{s.note}</p>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
