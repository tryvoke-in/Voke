import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { FIELD } from "@/components/hire/dashboard/formStyles";
import { CARD, ErrorNote, PRIMARY, PublicShell, QUIET, Spinner, dayTime } from "@/components/hire/dashboard/ui";
import { PublicOffer, hireTeamService } from "@/services/hireTeamService";

/** A candidate reads their offer and accepts or declines it. */
const OfferLetter: React.FC = () => {
  const { token = "" } = useParams();
  const [offer, setOffer] = useState<PublicOffer | null | undefined>(undefined);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => hireTeamService.publicOffer(token).then(setOffer).catch((e: Error) => { setError(e.message); setOffer((o) => o ?? null); }), [token]);
  useEffect(() => { void load(); }, [load]);

  const answer = async (accept: boolean) => {
    if (!accept && !window.confirm("Decline this offer? You can't undo this here.")) return;
    setBusy(true); setError(null);
    try { await hireTeamService.answerOffer(token, accept, name); } catch (e: any) { setError(e.message); }
    await load();
    setBusy(false);
  };

  return (
    <PublicShell>
      <SEO title="Your offer | Voke" description="Read and answer your offer." robots="noindex, nofollow" />
      {offer === undefined ? <Spinner /> : offer === null ? (
        <div className="text-center"><h1 className="font-serif text-3xl tracking-tight">This offer isn't open</h1><p className="mt-2 text-sm text-zinc-600">It may have been replaced by a newer one. Contact the company that sent it.</p></div>
      ) : (
        <>
          <p className="text-sm font-semibold text-[#0F6B38]">{offer.company}</p>
          <h1 className="mt-1 font-serif text-4xl tracking-tight">Your offer: {offer.job}</h1>
          <div className={`${CARD} mt-6 whitespace-pre-wrap break-words text-[15px] leading-relaxed`}>{offer.letter}</div>
          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
          {offer.status === "sent" ? (
            <form onSubmit={(e) => { e.preventDefault(); void answer(true); }} className={`${CARD} mt-4`}>
              <label className="block text-sm font-medium">Type your full name to accept<input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} /></label>
              <p className="mt-2 text-xs text-zinc-500">Your name and the time are saved with this version of the letter.</p>
              <div className="mt-4 flex items-center gap-5"><button type="submit" disabled={busy} className={PRIMARY}>Accept offer</button><button type="button" disabled={busy} onClick={() => answer(false)} className={QUIET}>Decline</button></div>
            </form>
          ) : <p role="status" className={`${CARD} mt-4 font-medium`}>{offer.status === "accepted" ? `Accepted by ${offer.signed_name}` : "You declined this offer"}{offer.answered_at && `, ${dayTime(offer.answered_at)}`}.</p>}
        </>
      )}
    </PublicShell>
  );
};

export default OfferLetter;
