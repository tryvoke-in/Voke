/**
 * Groq API Key Pool — Least-Connection + Round-Robin Load Balancer & Failover
 * Manages a pool of independent Groq API keys (GROQ_KEY_1..N, GROQ_API_KEYS, GROQ_API_KEY).
 * Uses Upstash Redis when configured + per-isolate cooldown & round-robin tie-breaking
 * so key saturation, leaks (401/403), or 429 rate limits seamlessly fail over without breaking interviews.
 */

import { redisPipeline, redisIncrWithTTL, redisDecrSafe } from "./upstash-redis.ts";
import { GROQ_MODEL, GROQ_REASONING } from "./groq-model.ts";

export const MAX_CONCURRENT_PER_KEY = 15;
export const TTL_SECONDS = 60; // Safety TTL — prevents zombie locks
const KEY_PREFIX = "groq:active:";

const keyCooldownUntil = new Map<string, number>();
let rrCounter = crypto.getRandomValues(new Uint32Array(1))[0];

export interface GroqSlot {
  apiKey: string;
  keyIndex: number;
  redisKey: string;
}

/**
 * Load all configured Groq API keys from environment variables (deduplicated).
 */
export function loadKeyPool(): string[] {
  const keys: string[] = [];
  const pushUnique = (val: string) => {
    const clean = val.trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  };

  for (let i = 1; i <= 10; i++) {
    pushUnique(Deno.env.get(`GROQ_KEY_${i}`) || "");
    pushUnique(Deno.env.get(`GROQ_API_KEY${i}`) || "");
    pushUnique(Deno.env.get(`GROQ_API_KEY_${i}`) || "");
  }
  const csvKeys = (Deno.env.get("GROQ_API_KEYS") || "").split(",");
  for (const k of csvKeys) {
    pushUnique(k);
  }
  pushUnique(Deno.env.get("GROQ_API_KEY") || "");
  pushUnique(Deno.env.get("Groq NEW KEY") || "");

  return keys;
}

export function markKeyCooldown(apiKey: string, durationMs: number): void {
  if (!apiKey || durationMs <= 0) return;
  const nextUntil = Date.now() + durationMs;
  const prevUntil = keyCooldownUntil.get(apiKey) || 0;
  if (nextUntil > prevUntil) {
    keyCooldownUntil.set(apiKey, nextUntil);
  }
}

export function isKeyInCooldown(apiKey: string): boolean {
  const until = keyCooldownUntil.get(apiKey);
  if (!until) return false;
  if (Date.now() >= until) {
    keyCooldownUntil.delete(apiKey);
    return false;
  }
  return true;
}

/**
 * Select the best available Groq API key using Least-Connection + Round-Robin tie-breaking.
 * Skips keys already tried in `excludeIndices` and deprioritizes keys in cooldown.
 */
export async function selectBestKey(excludeIndices?: Set<number>): Promise<GroqSlot | null> {
  const pool = loadKeyPool();

  if (pool.length === 0) {
    console.error("[groq-key-pool] No GROQ_KEY_* or GROQ_API_KEY environment variables configured.");
    return null;
  }

  const startOffset = rrCounter++ % pool.length;
  const candidateIndices: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    const idx = (startOffset + i) % pool.length;
    if (!excludeIndices?.has(idx)) {
      candidateIndices.push(idx);
    }
  }
  if (candidateIndices.length === 0) {
    return null;
  }

  // Prefer healthy (non-cooldown) keys first; only fall back to cooldown keys if all remaining are in cooldown
  const healthyIndices = candidateIndices.filter((idx) => !isKeyInCooldown(pool[idx]));
  const orderedIndices = healthyIndices.length > 0 ? healthyIndices : candidateIndices;

  const redisKeys = pool.map((_, i) => `${KEY_PREFIX}${i}`);
  let loads: number[] | null = null;
  try {
    const rawValues = await redisPipeline(redisKeys.map((k) => ["GET", k]));
    loads = rawValues.map((v) => {
      if (v === null || v === undefined) return 0;
      const n = typeof v === "number" ? v : parseInt(String(v), 10);
      return isNaN(n) ? 0 : Math.max(0, n);
    });
  } catch (err) {
    // Graceful degradation: round-robin across ordered healthy keys even if Redis is unreachable
    console.warn("[groq-key-pool] Redis unavailable, using round-robin fallback:", err);
  }

  if (!loads) {
    const chosenIdx = orderedIndices[0];
    return {
      apiKey: pool[chosenIdx],
      keyIndex: chosenIdx,
      redisKey: redisKeys[chosenIdx],
    };
  }

  let minLoad = Infinity;
  let bestIndex = -1;
  for (const idx of orderedIndices) {
    if (loads[idx] < minLoad) {
      minLoad = loads[idx];
      bestIndex = idx;
    }
  }

  if (bestIndex === -1 || minLoad >= MAX_CONCURRENT_PER_KEY) {
    console.warn(`[groq-key-pool] All candidate keys saturated. Loads: [${loads.join(", ")}]`);
    return null;
  }

  return {
    apiKey: pool[bestIndex],
    keyIndex: bestIndex,
    redisKey: redisKeys[bestIndex],
  };
}

/**
 * Acquire a slot: atomically INCR the key's counter + set TTL.
 */
export async function acquireSlot(slot: GroqSlot): Promise<void> {
  try {
    await redisIncrWithTTL(slot.redisKey, TTL_SECONDS);
    console.log(`[groq-key-pool] Slot acquired: key_${slot.keyIndex} (redisKey=${slot.redisKey})`);
  } catch (err) {
    console.warn("[groq-key-pool] Failed to acquire slot in Redis:", err);
  }
}

/**
 * Release a slot: atomically DECR the key's counter (floor at 0).
 */
export async function releaseSlot(slot: GroqSlot): Promise<void> {
  try {
    await redisDecrSafe(slot.redisKey);
    console.log(`[groq-key-pool] Slot released: key_${slot.keyIndex}`);
  } catch (err) {
    console.warn("[groq-key-pool] Failed to release slot in Redis:", err);
  }
}

export interface GroqRotationRequestOptions {
  messages: Array<{ role: string; content: string }>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  responseFormatJson?: boolean;
  timeoutMs?: number;
}

export interface GroqRotationResult {
  ok: boolean;
  status: number;
  aiContent?: string;
  data?: any;
  stream?: ReadableStream<Uint8Array> | null;
  keyIndex?: number;
  errors: string[];
}

/**
 * Call Groq chat completions across all keys in the pool with automatic load balancing,
 * per-key cooldown, and seamless failover if any key returns 401/403/429/5xx or times out.
 */
export async function callGroqWithRotation(opts: GroqRotationRequestOptions): Promise<GroqRotationResult> {
  const pool = loadKeyPool();
  const errors: string[] = [];
  if (pool.length === 0) {
    return { ok: false, status: 500, errors: ["No Groq API keys configured"] };
  }

  const tried = new Set<number>();
  const timeoutMs = opts.timeoutMs ?? 20_000;
  let lastStatus = 500;

  while (tried.size < pool.length) {
    const slot = await selectBestKey(tried);
    if (!slot) {
      lastStatus = 429;
      errors.push("All remaining Groq keys saturated");
      break;
    }
    tried.add(slot.keyIndex);
    await acquireSlot(slot);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${slot.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: opts.model || GROQ_MODEL,
          ...GROQ_REASONING,
          messages: opts.messages,
          temperature: opts.temperature ?? 0.6,
          max_completion_tokens: opts.maxTokens ?? 4096,
          ...(opts.stream ? { stream: true } : {}),
          ...(opts.responseFormatJson ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: controller.signal,
      });

      lastStatus = res.status;

      if (res.ok) {
        if (opts.stream) {
          return {
            ok: true,
            status: res.status,
            stream: res.body,
            keyIndex: slot.keyIndex,
            errors,
          };
        }
        const data = await res.json();
        const aiContent = data.choices?.[0]?.message?.content || "";
        if (aiContent.trim().length > 0) {
          return {
            ok: true,
            status: res.status,
            aiContent,
            data,
            keyIndex: slot.keyIndex,
            errors,
          };
        }
        errors.push(`[groq key_${slot.keyIndex}] Empty response body`);
        markKeyCooldown(slot.apiKey, 15_000);
        continue;
      }

      const errText = await res.text().catch(() => "");
      errors.push(`[groq key_${slot.keyIndex}] ${res.status}: ${errText.slice(0, 160)}`);

      if (res.status === 401 || res.status === 403) {
        markKeyCooldown(slot.apiKey, 300_000); // Dead/leaked key — bypass for 5 mins
      } else if (res.status === 429) {
        markKeyCooldown(slot.apiKey, 60_000); // Rate limited — rotate immediately & cool down 60s
      } else if (res.status >= 500) {
        markKeyCooldown(slot.apiKey, 20_000);
      } else if (res.status === 400) {
        // Bad payload/request schema won't succeed on another key
        break;
      }
    } catch (err: any) {
      lastStatus = 504;
      errors.push(`[groq key_${slot.keyIndex}] Exception: ${err?.message || err}`);
      markKeyCooldown(slot.apiKey, 20_000);
    } finally {
      clearTimeout(timer);
      await releaseSlot(slot);
    }
  }

  return { ok: false, status: lastStatus, errors };
}
