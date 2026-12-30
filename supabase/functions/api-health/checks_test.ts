import { checkAll, collectKeys } from "./checks.ts";

const eq = (a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};

const withFetch = async (answer: (url: string, key: string) => Response, env: Record<string, string>) => {
  const real = globalThis.fetch;
  globalThis.fetch = ((url: string, init: RequestInit = {}) => {
    const h = init.headers as Record<string, string>;
    return Promise.resolve(answer(url, h["x-goog-api-key"] || h.Authorization || ""));
  }) as typeof fetch;
  try {
    return await checkAll((n) => env[n]);
  } finally {
    globalThis.fetch = real;
  }
};

Deno.test("the same key in two secrets is listed once, with its place in the list", () => {
  const env: Record<string, string> = { LIST: "aaa1, bbb2,", ONE: "bbb2", TWO: "ccc3" };
  eq(collectKeys((n) => env[n], ["ONE", "TWO"], ["LIST"]), [
    { value: "aaa1", secrets: ["LIST"], position: "1 of 2" },
    { value: "bbb2", secrets: ["LIST", "ONE"], position: "2 of 2" },
    { value: "ccc3", secrets: ["TWO"] },
  ]);
});

Deno.test("reads each provider's answer", async () => {
  const keys = await withFetch((url, key) => {
    if (url.includes("googleapis")) {
      if (key === "g-day") return new Response('{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}', { status: 429 });
      if (key === "g-min") return new Response('{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel"}', { status: 429 });
      if (key === "g-bad") return new Response('{"reason":"API_KEY_INVALID"}', { status: 400 });
      return new Response("{}");
    }
    if (url.includes("groq")) return new Response("{}", { headers: { "x-ratelimit-remaining-requests": "12", "x-ratelimit-limit-requests": "1000" } });
    if (url.includes("rime")) return new Response("invalid subscription", { status: 401 });
    if (url.endsWith("/projects")) return Response.json({ projects: [{ project_id: "p" }] });
    if (url.endsWith("/balances")) return Response.json({ balances: [{ amount: 150.5, units: "usd" }] });
    if (url.endsWith("/balance")) return new Response("{}", { status: 403 });
    if (url.includes("github")) return Response.json({ resources: { core: { remaining: 0, limit: 5000 } } });
    return new Response("{}");
  }, {
    GEMINI_API_KEYS: "g-ok,g-day,g-min,g-bad", GROQ_API_KEY: "q-1", RIME_API_KEY: "r-1", DEEPGRAM_API_KEY: "d-1",
    SPEECHIFY_API_KEY: "s-1", GITHUB_TOKEN: "h-1", ONLINE_COMPILER_API_KEY: "c-1", RAZORPAY_KEY_ID: "rzp_test_1", RAZORPAY_KEY_SECRET: "x",
  });
  const of = (s: string) => keys.filter((k) => k.service === s);
  eq(of("gemini").map((k) => k.status), ["ok", "limited", "limited", "rejected"]);
  eq(/Daily/.test(of("gemini")[1].message), true);
  eq(of("groq")[0].left, { value: 12, total: 1000, unit: "requests today" });
  eq(of("rime")[0].status, "no_credit");
  eq(of("deepgram")[0].left, { value: 150.5, unit: "usd" });
  eq([of("speechify")[0].status, of("speechify")[0].left], ["ok", undefined]);
  eq(of("github")[0].status, "limited");
  eq(/test mode/.test(of("razorpay")[0].message), true);
});

Deno.test("a provider that fails does not break the others, and no key value is returned", async () => {
  const keys = await withFetch((url) => { if (url.includes("groq")) throw new Error("down secretvalue"); return new Response("{}"); }, {
    GROQ_API_KEY: "secretvalue-9999", GEMINI_API_KEYS: "secretvalue-8888",
  });
  eq(keys.find((k) => k.service === "groq")?.status, "unknown");
  eq(keys.find((k) => k.service === "gemini")?.status, "ok");
  eq(keys.find((k) => k.service === "rime")?.status, "missing");
  eq(JSON.stringify(keys).includes("secretvalue"), false);
});
