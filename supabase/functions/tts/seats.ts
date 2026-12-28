// Who speaks which interview. One seat per student, counted in Redis so every
// server copy sees the same numbers.
import { redisPipeline } from "../_shared/upstash-redis.ts";

export const VOICES = ["rime", "deepgram", "speechify"] as const;
export type Voice = (typeof VOICES)[number];

// seats: interviews at once. budget: characters of free credit.
// monthly: whether the credit comes back each month.
export const LIMITS: Record<Voice, { seats: number; budget: number; monthly: boolean }> = {
  rime: { seats: 5, budget: 1_500_000, monthly: true },
  deepgram: { seats: 5, budget: 6_000_000, monthly: false },
  speechify: { seats: 2, budget: 480_000, monthly: true },
};

const SEAT_SECONDS = 150; // a closed tab frees its seat after this
const CHARS_PER_10_MIN = 3600;

const seatKey = (v: Voice) => `tts:seats:${v}`;
const month = () => new Date().toISOString().slice(0, 7);
const usedKey = (v: Voice) => `tts:used:${v}:${LIMITS[v].monthly ? month() : "all"}`;
const errorKey = (v: Voice) => `tts:errors:${v}:${month()}`;
const voiceKey = (user: string) => `tts:voice:${user}`;

// Picks the voice with the largest share of free seats that can also pay for
// every seated interview, and takes the seat in the same step.
const TAKE_SEAT = `
local now, user, reserve = tonumber(ARGV[1]), ARGV[2], tonumber(ARGV[3])
local best, bestShare = 0, 0
for i = 1, 3 do
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', now)
  redis.call('ZREM', KEYS[i], user)
  local cap, budget = tonumber(ARGV[2 + i * 2]), tonumber(ARGV[3 + i * 2])
  if cap > 0 then
    local taken = redis.call('ZCARD', KEYS[i])
    local used = tonumber(redis.call('GET', KEYS[3 + i]) or '0')
    local share = (cap - taken) / cap
    if share > bestShare and used + (taken + 1) * reserve <= budget then
      best, bestShare = i, share
    end
  end
end
if best > 0 then
  redis.call('ZADD', KEYS[best], now + ${SEAT_SECONDS}, user)
  redis.call('SET', KEYS[7], best, 'EX', 14400)
else
  redis.call('DEL', KEYS[7])
end
return best`;

/** Seats the student on a voice, or returns null when all are full or spent. */
export async function takeSeat(user: string, minutes: number, usable: Voice[]): Promise<Voice | null> {
  const reserve = Math.ceil((Math.min(Math.max(minutes, 10), 180) / 10) * CHARS_PER_10_MIN);
  const [picked] = await redisPipeline([[
    "EVAL", TAKE_SEAT, "7",
    ...VOICES.map(seatKey), ...VOICES.map(usedKey), voiceKey(user),
    String(Math.floor(Date.now() / 1000)), user, String(reserve),
    ...VOICES.flatMap((v) => [String(usable.includes(v) ? LIMITS[v].seats : 0), String(LIMITS[v].budget)]),
  ]]);
  return typeof picked === "number" && picked > 0 ? VOICES[picked - 1] : null;
}

export async function seatedVoice(user: string): Promise<Voice | null> {
  const [i] = await redisPipeline([["GET", voiceKey(user)]]);
  return VOICES[Number(i) - 1] ?? null;
}

export async function keepSeat(user: string, voice: Voice) {
  await redisPipeline([["ZADD", seatKey(voice), String(Math.floor(Date.now() / 1000) + SEAT_SECONDS), user]]);
}

export async function freeSeat(user: string) {
  await redisPipeline([...VOICES.map((v) => ["ZREM", seatKey(v), user]), ["DEL", voiceKey(user)]]);
}

export async function countSpoken(voice: Voice, chars: number) {
  await redisPipeline([["INCRBY", usedKey(voice), String(chars)]]);
}

export async function countError(voice: Voice) {
  await redisPipeline([["INCR", errorKey(voice)]]);
}

export async function usage() {
  const now = String(Math.floor(Date.now() / 1000));
  const rows = await redisPipeline(VOICES.flatMap((v) => [
    ["ZCOUNT", seatKey(v), now, "+inf"], ["GET", usedKey(v)], ["GET", errorKey(v)],
  ]));
  return VOICES.map((v, i) => ({
    voice: v,
    seatsInUse: Number(rows[i * 3] ?? 0),
    seats: LIMITS[v].seats,
    used: Number(rows[i * 3 + 1] ?? 0),
    budget: LIMITS[v].budget,
    monthly: LIMITS[v].monthly,
    errors: Number(rows[i * 3 + 2] ?? 0),
  }));
}
