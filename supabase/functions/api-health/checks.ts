// One tiny real request per API key, so the admin panel shows what each
// provider answers right now. Key values never leave this file: only the last
// four characters and the Supabase secret name are returned.
import { GROQ_MODEL, GROQ_REASONING } from "../_shared/groq-model.ts";

export type Status = "ok" | "limited" | "no_credit" | "rejected" | "missing" | "unknown";

export interface KeyCheck {
  service: string;
  secrets: string[]; // Supabase secret names holding this key
  position?: string; // "2 of 5" when the secret is a comma-separated list
  ending?: string;
  status: Status;
  message: string;
  left?: { value: number; total?: number; unit: "requests today" | "requests this hour" | "usd" };
}

type Env = (name: string) => string | undefined;
type Result = Pick<KeyCheck, "status" | "message" | "left">;
interface Key { value: string; secrets: string[]; position?: string }

const TIMEOUT_MS = 10_000;
const http = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
const json = (auth: Record<string, string>, body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...auth },
  body: JSON.stringify(body),
});
const ok = (left?: KeyCheck["left"]): Result => ({ status: "ok", message: "Working", ...(left ? { left } : {}) });

/** Every distinct key in these secrets. The same key saved twice is listed once. */
export function collectKeys(env: Env, names: string[], lists: string[] = []): Key[] {
  const found = new Map<string, Key>();
  const add = (value: string, secret: string, position?: string) => {
    const seen = found.get(value);
    if (!seen) found.set(value, { value, secrets: [secret], position });
    else if (!seen.secrets.includes(secret)) seen.secrets.push(secret);
  };
  for (const name of lists) {
    const parts = (env(name) || "").split(",").map((k) => k.trim()).filter(Boolean);
    parts.forEach((k, i) => add(k, name, `${i + 1} of ${parts.length}`));
  }
  for (const name of names) {
    const value = env(name)?.trim();
    if (value) add(value, name);
  }
  return [...found.values()];
}

/** What the usual error codes mean. */
function fromStatus(status: number): Result {
  if (status === 401 || status === 403) return { status: "rejected", message: "The key was refused. Replace it." };
  if (status === 402) return { status: "no_credit", message: "Out of credit. Top up or replace the key." };
  if (status === 429) return { status: "limited", message: "Rate limit reached. It clears by itself." };
  if (status >= 500) return { status: "unknown", message: `The service is having trouble (error ${status}). The key may be fine.` };
  return { status: "unknown", message: `Unexpected answer (error ${status}).` };
}

export async function gemini(key: string): Promise<Result> {
  const res = await http(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    json({ "x-goog-api-key": key }, { contents: [{ role: "user", parts: [{ text: "Hi" }] }], generationConfig: { maxOutputTokens: 1 } }),
  );
  if (res.ok) return ok();
  const text = await res.text();
  if (res.status === 429) {
    return /PerDay/i.test(text)
      ? { status: "limited", message: "Daily limit reached. It resets at midnight Pacific time." }
      : { status: "limited", message: "Per-minute limit reached. It clears within a minute or so." };
  }
  if (res.status === 400 && /API_KEY_INVALID|API key (not valid|expired)/i.test(text)) return fromStatus(401);
  return fromStatus(res.status);
}

export async function groq(key: string): Promise<Result> {
  const res = await http(
    "https://api.groq.com/openai/v1/chat/completions",
    json({ Authorization: `Bearer ${key}` }, { model: GROQ_MODEL, ...GROQ_REASONING, messages: [{ role: "user", content: "Hi" }], max_completion_tokens: 16 }),
  );
  if (res.ok) {
    await res.body?.cancel();
    const remaining = res.headers.get("x-ratelimit-remaining-requests");
    const total = Number(res.headers.get("x-ratelimit-limit-requests"));
    return ok(remaining === null ? undefined : { value: Number(remaining), total: total || undefined, unit: "requests today" });
  }
  const text = await res.text();
  if (res.status === 429 && /per day|TPD|RPD/i.test(text)) return { status: "limited", message: "Daily limit reached. It frees up again over the day." };
  if (/organization_restricted/i.test(text)) return { status: "rejected", message: "Groq has restricted this account. Use a key from another account." };
  return fromStatus(res.status);
}

export async function rime(key: string): Promise<Result> {
  const res = await http("https://coda.api.rime.ai/", json({ Authorization: `Bearer ${key}`, Accept: "audio/mpeg" }, { speaker: "astra", text: "Hi.", modelId: "mistv3", lang: "en" }));
  if (res.ok) { await res.body?.cancel(); return ok(); }
  const text = await res.text();
  // Rime answers 401 for a lapsed plan too
  if (/subscription/i.test(text)) return { status: "no_credit", message: "The Rime plan has lapsed or run out. Check billing." };
  return fromStatus(res.status);
}

export async function deepgram(key: string): Promise<Result> {
  const auth = { Authorization: `Token ${key}` };
  const res = await http("https://api.deepgram.com/v1/speak?model=aura-2-thalia-en", json(auth, { text: "Hi." }));
  await res.body?.cancel();
  if (!res.ok) return fromStatus(res.status);
  return ok(await balance(async () => {
    const { projects } = await (await http("https://api.deepgram.com/v1/projects", { headers: auth })).json();
    const { balances } = await (await http(`https://api.deepgram.com/v1/projects/${projects[0].project_id}/balances`, { headers: auth })).json();
    const usd = balances.filter((b: { units?: string }) => b.units?.toLowerCase() === "usd");
    return usd.length ? usd.reduce((sum: number, b: { amount: number }) => sum + b.amount, 0) : undefined;
  }));
}

export async function speechify(key: string): Promise<Result> {
  const auth = { Authorization: `Bearer ${key}` };
  const res = await http("https://api.speechify.ai/v1/audio/speech", json(auth, { input: "Hi.", voice_id: "geffen_32", audio_format: "mp3", model: "simba-3.5" }));
  await res.body?.cancel();
  if (!res.ok) return fromStatus(res.status);
  return ok(await balance(async () => (await (await http("https://api.speechify.ai/v1/workspaces/current/balance", { headers: auth })).json()).available_usd));
}

/** Some keys may speak but not read billing; then the balance is left out. */
async function balance(read: () => Promise<number | undefined>): Promise<KeyCheck["left"]> {
  try {
    const value = await read();
    return typeof value === "number" && Number.isFinite(value) ? { value, unit: "usd" } : undefined;
  } catch {
    return undefined;
  }
}

export async function github(key: string): Promise<Result> {
  const res = await http("https://api.github.com/rate_limit", { headers: { Authorization: `Bearer ${key}`, "User-Agent": "voke-admin" } });
  if (!res.ok) { await res.body?.cancel(); return fromStatus(res.status); }
  const { remaining, limit } = (await res.json()).resources.core;
  const left = { value: remaining, total: limit, unit: "requests this hour" as const };
  return remaining > 0 ? ok(left) : { status: "limited", message: "Hourly limit reached. It resets within the hour.", left };
}

export async function compiler(key: string): Promise<Result> {
  const res = await http("https://api.onlinecompiler.io/api/run-code-sync/", json({ Authorization: key }, { compiler: "python-3.14", code: "print(1)", input: "" }));
  await res.body?.cancel();
  return res.ok ? ok() : fromStatus(res.status);
}

export async function razorpay(id: string, secret: string): Promise<Result> {
  const res = await http("https://api.razorpay.com/v1/payments?count=1", { headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}` } });
  await res.body?.cancel();
  if (!res.ok) return fromStatus(res.status);
  return id.startsWith("rzp_test_") ? { status: "ok", message: "Working, in test mode. Real payments are not taken." } : ok();
}

async function run(service: string, key: Key, check: () => Promise<Result>): Promise<KeyCheck> {
  const base = { service, secrets: key.secrets, position: key.position, ending: key.value.slice(-4) };
  try {
    return { ...base, ...(await check()) };
  } catch {
    return { ...base, status: "unknown", message: "No answer in time. Check again in a minute." };
  }
}

const numbered = (prefix: string) => Array.from({ length: 10 }, (_, i) => `${prefix}${i + 1}`);

export async function checkAll(env: Env): Promise<KeyCheck[]> {
  const jobs: Promise<KeyCheck>[] = [];
  const add = (service: string, keys: Key[], saveAs: string, check: (key: string) => Promise<Result>) => {
    if (!keys.length) jobs.push(Promise.resolve({ service, secrets: [saveAs], status: "missing", message: "No key is saved." }));
    for (const key of keys) jobs.push(run(service, key, () => check(key.value)));
  };

  add("gemini", collectKeys(env, ["PRO_INTERVIEW_GEMINI_KEY", "GOOGLE_API_KEY_PRO", "GOOGLE_API_KEY", "GEMINI_API_KEY_FALLBACK"], ["GEMINI_API_KEYS"]), "GEMINI_API_KEYS", gemini);
  add("groq", collectKeys(env, [...numbered("GROQ_KEY_"), ...numbered("GROQ_API_KEY"), ...numbered("GROQ_API_KEY_"), "GROQ_API_KEY", "COMPANY_JOBS_GROQ_KEY"], ["GROQ_API_KEYS"]), "GROQ_API_KEYS", groq);
  for (const [service, name, check] of [
    ["rime", "RIME_API_KEY", rime],
    ["deepgram", "DEEPGRAM_API_KEY", deepgram],
    ["speechify", "SPEECHIFY_API_KEY", speechify],
    ["compiler", "ONLINE_COMPILER_API_KEY", compiler],
    ["github", "GITHUB_TOKEN", github],
  ] as const) add(service, collectKeys(env, [name]), name, check);

  const id = env("RAZORPAY_KEY_ID")?.trim(), secret = env("RAZORPAY_KEY_SECRET")?.trim();
  const names = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"];
  if (id && secret) jobs.push(run("razorpay", { value: id, secrets: names }, () => razorpay(id, secret)));
  else jobs.push(Promise.resolve({ service: "razorpay", secrets: names, status: "missing", message: "The key or its secret is not saved." }));

  return await Promise.all(jobs);
}
