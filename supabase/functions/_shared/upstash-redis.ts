/**
 * Upstash Redis REST Client
 * Lightweight, Deno-compatible HTTP client for Upstash Redis REST API.
 * Used exclusively by the college-interview-evaluator load balancer.
 */

const REDIS_URL = Deno.env.get("UPSTASH_REDIS_REST_URL") || "";
const REDIS_TOKEN = Deno.env.get("UPSTASH_REDIS_REST_TOKEN") || "";

function redisHeaders(): HeadersInit {
  return {
    Authorization: `Bearer ${REDIS_TOKEN}`,
    "Content-Type": "application/json",
  };
}

/**
 * Execute a Redis pipeline (batch of commands) in a single HTTP round-trip.
 * Returns array of results in same order as commands.
 */
export async function redisPipeline(commands: string[][]): Promise<(number | string | null)[]> {
  if (!REDIS_URL || !REDIS_TOKEN) {
    console.warn("[upstash-redis] Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN");
    return commands.map(() => null);
  }

  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: "POST",
    headers: redisHeaders(),
    body: JSON.stringify(commands),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Redis pipeline failed ${res.status}: ${text}`);
  }

  const json: Array<{ result: number | string | null; error?: string }> = await res.json();
  return json.map((item) => (item.error ? null : item.result));
}

/**
 * Atomically increment a key AND set its TTL in one pipeline.
 * Ensures zombie keys expire even if the edge function crashes.
 */
export async function redisIncrWithTTL(key: string, ttlSeconds: number): Promise<number> {
  const results = await redisPipeline([
    ["INCR", key],
    ["EXPIRE", key, String(ttlSeconds)],
  ]);
  return typeof results[0] === "number" ? results[0] : 1;
}

/**
 * Safely decrement a key, never going below 0.
 * Uses a Lua script executed via EVAL to be atomic.
 */
export async function redisDecrSafe(key: string): Promise<void> {
  if (!REDIS_URL || !REDIS_TOKEN) return;

  // Lua: only DECR if current value > 0
  const script = `
    local v = redis.call('GET', KEYS[1])
    if v and tonumber(v) > 0 then
      return redis.call('DECR', KEYS[1])
    end
    return 0
  `;

  await fetch(`${REDIS_URL}/eval`, {
    method: "POST",
    headers: redisHeaders(),
    body: JSON.stringify([script, 1, key]),
  });
}

/**
 * Simple GET — returns current integer value (0 if key missing).
 */
export async function redisGet(key: string): Promise<number> {
  if (!REDIS_URL || !REDIS_TOKEN) return 0;

  const res = await fetch(`${REDIS_URL}/get/${encodeURIComponent(key)}`, {
    headers: redisHeaders(),
  });

  if (!res.ok) return 0;
  const json = await res.json();
  return typeof json.result === "string" ? parseInt(json.result, 10) || 0 : 0;
}
