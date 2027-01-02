import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { CARD, ErrorNote, PRIMARY, PublicShell, Spinner, dayTime, timeZone } from "@/components/hire/dashboard/ui";
import { PublicRound, hireTeamService } from "@/services/hireTeamService";

/** A candidate picks one of the offered interview times. */
const InterviewTime: React.FC = () => {
  const { token = "" } = useParams();
  const [round, setRound] = useState<PublicRound | null | undefined>(undefined);
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => hireTeamService.publicRound(token).then(setRound).catch((e: Error) => { setError(e.message); setRound((r) => r ?? null); }), [token]);
  useEffect(() => { void load(); }, [load]);

  const pick = async () => {
    if (!slot) return;
    setBusy(true); setError(null);
    try { await hireTeamService.pickSlot(token, slot); } catch (e: any) { setError(e.message); }
    await load();
    setBusy(false);
  };

  return (
    <PublicShell>
      <SEO title="Pick an interview time | Voke" description="Choose a time for your interview." robots="noindex, nofollow" />
      {round === undefined ? <Spinner /> : round === null ? (
        <div className="text-center"><h1 className="font-serif text-3xl tracking-tight">This interview isn't available</h1><p className="mt-2 text-sm text-zinc-600">It may have been cancelled. Contact the company that invited you.</p></div>
      ) : (
        <>
          <p className="text-sm font-semibold text-[#0F6B38]">{round.company}</p>
          <h1 className="mt-1 font-serif text-4xl tracking-tight">{round.starts_at ? "You're booked" : "Pick a time to talk"}</h1>
          <p className="mt-2 text-sm text-zinc-600">{round.round} for {round.job}, {round.duration_min} minutes.</p>
          <div className={`${CARD} mt-6`}>
            {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
            {round.starts_at ? (
              <>
                <p className="text-lg font-semibold">{dayTime(round.starts_at)}</p>
                <p className="text-sm text-zinc-600">{timeZone()} time</p>
                {round.meeting_link ? <a href={round.meeting_link} target="_blank" rel="noreferrer" className={`${PRIMARY} mt-4`}>Open meeting link</a> : <p className="mt-3 text-sm text-zinc-600">{round.company} will send you the details for joining.</p>}
                <p className="mt-4 text-sm text-zinc-600">Keep this page: it always shows the current time. To change it, contact {round.company}.</p>
              </>
            ) : round.slots.length === 0 ? <p className="text-sm text-zinc-600">All of these times have passed. Ask {round.company} for new ones.</p> : (
              <>
                <fieldset><legend className="text-sm font-medium">Times shown in {timeZone()} time</legend>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {round.slots.map((s) => <label key={s} className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-300 p-3.5 text-sm font-medium has-[:checked]:border-[#0F6B38] has-[:checked]:bg-emerald-50"><input type="radio" name="slot" className="accent-[#0F6B38]" checked={slot === s} onChange={() => setSlot(s)} />{dayTime(s)}</label>)}
                  </div>
                </fieldset>
                <button type="button" onClick={pick} disabled={!slot || busy} className={`${PRIMARY} mt-5`}>Confirm time</button>
              </>
            )}
          </div>
        </>
      )}
    </PublicShell>
  );
};

export default InterviewTime;
