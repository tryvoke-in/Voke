/**
 * Groq API Key Pool — Least-Connection Load Balancer
 * Manages a pool of up to 5 independent Groq API keys.
 * Uses Upstash Redis to track live concurrency per key across all edge instances.
 */

import { redisPipeline, redisIncrWithTTL, redisDecrSafe } from "./upstash-redis.ts";

export const MAX_CONCURRENT_PER_KEY = 15;
export const TTL_SECONDS = 60; // Safety TTL — prevents zombie locks
const KEY_PREFIX = "groq:active:";

export interface GroqSlot {
  apiKey: string;
  keyIndex: number;
  redisKey: string;
}

/**
 * Load all configured Groq API keys from environment variables.
 * Reads GROQ_KEY_1 through GROQ_KEY_5, filters empty values.
 * Falls back to GROQ_API_KEY if none are specified.
 */
function loadKeyPool(): string[] {
  const keys: string[] = [];
  for (let i = 1; i <= 5; i++) {
    const key = (Deno.env.get(`GROQ_KEY_${i}`) || "").trim();
    if (key) keys.push(key);
  }
  if (keys.length === 0) {
    const defaultKey = (Deno.env.get("GROQ_API_KEY") || "").trim();
    if (defaultKey) keys.push(defaultKey);
  }
  return keys;
}

/**
 * Select the best available Groq API key using Least-Connection algorithm.
 *
 * Algorithm:
 * 1. Pipeline-GET all active counters from Redis in one HTTP call.
 * 2. Find the key with the lowest active count.
 * 3. If that minimum is < MAX_CONCURRENT_PER_KEY, claim that slot.
 * 4. If ALL keys are saturated (>= MAX_CONCURRENT_PER_KEY), return null → 429.
 *
 * Returns: GroqSlot (apiKey, keyIndex, redisKey) or null if all saturated.
 */
export async function selectBestKey(): Promise<GroqSlot | null> {
  const pool = loadKeyPool();

  if (pool.length === 0) {
    console.error("[groq-key-pool] No GROQ_KEY_* or GROQ_API_KEY environment variables configured.");
    return null;
  }

  // Batch-GET all counters in one Redis pipeline call
  const redisKeys = pool.map((_, i) => `${KEY_PREFIX}${i}`);
  const commands = redisKeys.map((k) => ["GET", k]);

  let rawValues: (number | string | null)[];
  try {
    rawValues = await redisPipeline(commands);
  } catch (err) {
    // If Redis is unreachable, fallback: use first key (graceful degradation)
    console.warn("[groq-key-pool] Redis unavailable, falling back to key index 0:", err);
    return {
      apiKey: pool[0],
      keyIndex: 0,
      redisKey: `${KEY_PREFIX}0`,
    };
  }

  // Parse into integer load counts
  const loads = rawValues.map((v) => {
    if (v === null || v === undefined) return 0;
    const n = typeof v === "number" ? v : parseInt(String(v), 10);
    return isNaN(n) ? 0 : Math.max(0, n);
  });

  // Find the key index with the minimum load
  let minLoad = Infinity;
  let bestIndex = -1;

  for (let i = 0; i < loads.length; i++) {
    if (loads[i] < minLoad) {
      minLoad = loads[i];
      bestIndex = i;
    }
  }

  // All slots saturated
  if (bestIndex === -1 || minLoad >= MAX_CONCURRENT_PER_KEY) {
    console.warn(`[groq-key-pool] All ${pool.length} keys saturated. Loads: [${loads.join(", ")}]`);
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
 * Must be called BEFORE dispatching the upstream request.
 */
export async function acquireSlot(slot: GroqSlot): Promise<void> {
  try {
    await redisIncrWithTTL(slot.redisKey, TTL_SECONDS);
    console.log(`[groq-key-pool] Slot acquired: key_${slot.keyIndex} (redisKey=${slot.redisKey})`);
  } catch (err) {
    // Non-fatal: log and continue (request still gets through)
    console.warn("[groq-key-pool] Failed to acquire slot in Redis:", err);
  }
}

/**
 * Release a slot: atomically DECR the key's counter (floor at 0).
 * Must be called in a finally block AFTER the upstream request completes (or fails).
 */
export async function releaseSlot(slot: GroqSlot): Promise<void> {
  try {
    await redisDecrSafe(slot.redisKey);
    console.log(`[groq-key-pool] Slot released: key_${slot.keyIndex}`);
  } catch (err) {
    console.warn("[groq-key-pool] Failed to release slot in Redis:", err);
  }
}
