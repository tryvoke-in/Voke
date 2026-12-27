import type { Videos } from "./videos.ts";

const KEEP_VIDEO_MS = 30 * 24 * 60 * 60_000;

/** Removes recordings older than 30 days, analysed or not. Runs when someone opens a list. */
export function removeOldVideos(db: any, videos: Videos, slots: Record<string, any>[], background: (job: Promise<unknown>) => void) {
  const old = slots.filter((s) => s.consent_at && !s.videos_deleted_at && Date.now() - Date.parse(s.starts_at) > KEEP_VIDEO_MS).slice(0, 20);
  if (!old.length) return;
  background((async () => {
    for (const slot of old) {
      try {
        await videos.removeFolder(slot.id);
        await db.from("human_interview_slots").update({ videos_deleted_at: new Date().toISOString() }).eq("id", slot.id);
      } catch (err) {
        console.warn("[college-portal] old recording:", (err as Error).message);
      }
    }
  })());
}
