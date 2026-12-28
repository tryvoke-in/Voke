// Who speaks which interview. One seat per student, counted in Redis so every
// server copy sees the same numbers.
import { redisPipeline } from "../_shared/upstash-redis.ts";

export const VOICES = ["rime", "deepgram", "speechify"] as const;
export type Voice = (typeof VOICES)[number];

// rpm: requests a minute Voke allows itself. concurrent: requests at the same
// moment. budget: characters of free credit. monthly: credit comes back monthly.
// Published limits (checked Dec 2026): Speechify 1 a second and 3 at once;
// Deepgram 15 at once; Rime publishes none, so both of its values are cautious.
export const LIMITS: Record<Voice, { rpm: number; concurrent: number; budget: number; monthly: boolean }> = {
  rime: { rpm: 120, concurrent: 10, budget: 1_500_000, monthly: true },
  deepgram: { rpm: 160, concurrent: 12, budget: 6_000_000, monthly: false },
  speechify: { rpm: 48, concurrent: 3, budget: 480_000, monthly: true },
};

// One interview asked for 5.2 sentences a minute in testing; 8 leaves room.
const RPM_PER_INTERVIEW = 8;
const CHARS_PER_MINUTE = 300;

const SEAT_SECONDS = 150; // a closed tab frees its seat after this

const seatKey = (v: Voice) => `tts:seats:${v}`;
const month = () => new Date().toISOString().slice(0, 7);
const usedKey = (v: Voice) => `tts:used:${v}:${LIMITS[v].monthly ? month() : "all"}`;
const errorKey = (v: Voice) => `tts:errors:${v}:${month()}`;
const voiceKey = (user: string) => `tts:voice:${user}`;
const needKey = (v: Voice) => `tts:need:${v}`; // credit each seated interview may use
const rpmKey = (v: Voice) => `tts:rpm:${v}`; // lowered limit after "too many requests"
const reqKey = (v: Voice) => `tts:req:${v}`;
const busyKey = (v: Voice) => `tts:busy:${v}`;

// A voice takes a new interview only if its request limit and its credit can
// carry every seated interview plus this one. The least loaded voice wins.
const TAKE_SEAT = `
local now, user, reserve, perInterview = tonumber(ARGV[1]), ARGV[2], tonumber(ARGV[3]), tonumber(ARGV[4])
local best, bestShare = 0, 0
for i = 1, 3 do
  for _, gone in ipairs(redis.call('ZRANGEBYSCORE', KEYS[i], '-inf', now)) do redis.call('HDEL', KEYS[6 + i], gone) end
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', now)
  redis.call('ZREM', KEYS[i], user)
  redis.call('HDEL', KEYS[6 + i], user)
end
for i = 1, 3 do
  local rpm, budget = tonumber(ARGV[2 + i * 3]), tonumber(ARGV[3 + i * 3])
  local lowered = tonumber(redis.call('GET', KEYS[9 + i]) or '0')
  if lowered > 0 and lowered < rpm then rpm = lowered end
  -- never more interviews than the voice can serve at the same moment
  local cap = math.min(math.floor(rpm / perInterview), tonumber(ARGV[4 + i * 3]))
  if cap > 0 then
    local taken = redis.call('ZCARD', KEYS[i])
    local need = reserve
    for _, n in ipairs(redis.call('HVALS', KEYS[6 + i])) do need = need + tonumber(n) end
    local share = (cap - taken) / cap
    if share > bestShare and tonumber(redis.call('GET', KEYS[3 + i]) or '0') + need <= budget then
      best, bestShare = i, share
    end
  end
end
if best > 0 then
  redis.call('ZADD', KEYS[best], now + ${SEAT_SECONDS}, user)
  redis.call('HSET', KEYS[6 + best], user, reserve)
  redis.call('SET', KEYS[13], best, 'EX', 14400)
else
  redis.call('DEL', KEYS[13])
end
return best`;

/** Seats the student on a voice, or returns null when all are full or spent. */
export async function takeSeat(user: string, minutes: number, usable: Voice[]): Promise<Voice | null> {
  const reserve = Math.min(Math.max(minutes, 5), 180) * CHARS_PER_MINUTE;
  const [picked] = await redisPipeline([[
    "EVAL", TAKE_SEAT, "13",
    ...VOICES.map(seatKey), ...VOICES.map(usedKey), ...VOICES.map(needKey), ...VOICES.map(rpmKey), voiceKey(user),
    String(Math.floor(Date.now() / 1000)), user, String(reserve), String(RPM_PER_INTERVIEW),
    ...VOICES.flatMap((v) => [String(usable.includes(v) ? LIMITS[v].rpm : 0), String(LIMITS[v].budget), String(LIMITS[v].concurrent)]),
  ]]);
  return typeof picked === "number" && picked > 0 ? VOICES[picked - 1] : null;
}

// Every request books a place first, so a voice is never sent more than its
// limit: a sixth of the minute limit in any 10 seconds, and `concurrent` at once.
const BOOK = `
local now, id = tonumber(ARGV[1]), ARGV[2]
local rpm = tonumber(ARGV[3])
local lowered = tonumber(redis.call('GET', KEYS[3]) or '0')
if lowered > 0 and lowered < rpm then rpm = lowered end
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - 10000)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now)
if redis.call('ZCARD', KEYS[1]) >= math.floor(rpm / 6) or redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[4]) then return 0 end
redis.call('ZADD', KEYS[1], now, id)
redis.call('ZADD', KEYS[2], now + 6000, id)
redis.call('EXPIRE', KEYS[1], 60)
redis.call('EXPIRE', KEYS[2], 60)
return 1`;

/**
 * Waits up to `waitMs` for room. Returns a release function, or null. A backup
 * request may only use half of the limit, so it never crowds out the interviews
 * seated on that voice.
 */
export async function bookRequest(voice: Voice, waitMs: number, backup = false): Promise<(() => Promise<unknown>) | null> {
  const id = crypto.randomUUID(), until = Date.now() + waitMs;
  for (;;) {
    const [ok] = await redisPipeline([[
      "EVAL", BOOK, "3", reqKey(voice), busyKey(voice), rpmKey(voice),
      String(Date.now()), id, String(Math.floor(LIMITS[voice].rpm / (backup ? 2 : 1))), String(Math.floor(LIMITS[voice].concurrent / (backup ? 2 : 1))),
    ]]);
    // null means Redis is not there: do not block the voice for that
    if (ok !== 0) return () => redisPipeline([["ZREM", busyKey(voice), id]]);
    if (Date.now() >= until) return null;
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** After "too many requests": halve this voice's limit for an hour. */
export async function lowerLimit(voice: Voice) {
  const [now] = await redisPipeline([["GET", rpmKey(voice)]]);
  const next = Math.max(RPM_PER_INTERVIEW, Math.floor((Number(now) || LIMITS[voice].rpm) / 2));
  await redisPipeline([["SET", rpmKey(voice), String(next), "EX", "3600"]]);
}

export async function seatedVoice(user: string): Promise<Voice | null> {
  const [i] = await redisPipeline([["GET", voiceKey(user)]]);
  return VOICES[Number(i) - 1] ?? null;
}

export async function keepSeat(user: string, voice: Voice) {
  await redisPipeline([["ZADD", seatKey(voice), String(Math.floor(Date.now() / 1000) + SEAT_SECONDS), user]]);
}

export async function freeSeat(user: string) {
  await redisPipeline([...VOICES.flatMap((v) => [["ZREM", seatKey(v), user], ["HDEL", needKey(v), user]]), ["DEL", voiceKey(user)]]);
}

export async function countSpoken(voice: Voice, chars: number) {
  await redisPipeline([["INCRBY", usedKey(voice), String(chars)]]);
}

export async function countError(voice: Voice) {
  await redisPipeline([["INCR", errorKey(voice)]]);
}

export async function usage() {
  const now = Math.floor(Date.now() / 1000);
  const rows = await redisPipeline(VOICES.flatMap((v) => [
    ["ZCOUNT", seatKey(v), String(now), "+inf"], ["GET", usedKey(v)], ["GET", errorKey(v)],
    ["ZCOUNT", reqKey(v), String(Date.now() - 10000), "+inf"], ["GET", rpmKey(v)],
  ]));
  return VOICES.map((v, i) => {
    const rpm = Math.min(Number(rows[i * 5 + 4]) || LIMITS[v].rpm, LIMITS[v].rpm);
    return {
      voice: v,
      seatsInUse: Number(rows[i * 5] ?? 0),
      seats: Math.min(Math.floor(rpm / RPM_PER_INTERVIEW), LIMITS[v].concurrent),
      requestsNow: Number(rows[i * 5 + 3] ?? 0) * 6,
      rpm,
      used: Number(rows[i * 5 + 1] ?? 0),
      budget: LIMITS[v].budget,
      monthly: LIMITS[v].monthly,
      errors: Number(rows[i * 5 + 2] ?? 0),
    };
  });
}
