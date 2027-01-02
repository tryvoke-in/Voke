import React, { useState } from "react";
import { toast } from "sonner";
import { FIELD } from "@/components/hire/dashboard/formStyles";
import { AREA, CARD, PRIMARY, QUIET, SECONDARY, copyText, dayTime, rupees } from "@/components/hire/dashboard/ui";
import { Candidate, Member, Offer, hireTeamService } from "@/services/hireTeamService";

type Run = (fn: () => Promise<unknown>, done?: string) => Promise<boolean>;

const STATUS: Record<Offer["status"], string> = {
  pending: "Waiting for approval", approved: "Approved, not sent yet", returned: "Sent back for changes", sent: "With the candidate",
  accepted: "Accepted", declined: "Declined", replaced: "Replaced by a newer version",
};
const date = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const offerLink = (token: string) => `${window.location.origin}/offer/${token}`;

const template = (d: Candidate, ctc: number, joining: string) => `Dear ${d.application.name},

We are pleased to offer you the position of ${d.job.title} at ${d.job.company_name}.

Your annual cost to company (CTC) will be ${rupees(ctc)}, before applicable taxes and deductions.

Your expected joining date is ${date(joining)}.

This offer depends on verification of the details and documents you have shared with us.

We look forward to working with you.

${d.job.company_name}`;

const OfferForm: React.FC<{ data: Candidate; team: Member[]; latest?: Offer; run: Run; onClose: () => void }> = ({ data, team, latest, run, onClose }) => {
  const approvers = team.filter((m) => m.joined && (m.role === "admin" || m.role === "hiring_manager"));
  const [ctc, setCtc] = useState(latest ? String(latest.annual_ctc) : "");
  const [joining, setJoining] = useState(latest?.joining_date ?? "");
  const [letter, setLetter] = useState(latest?.letter ?? "");
  const [approver, setApprover] = useState(latest?.approver_id ?? approvers[0]?.id ?? "");
  const ready = Number(ctc) > 0 && !!joining;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // The letter is what gets signed, so it has to say the same as the numbers beside it.
    if (!letter.includes(rupees(Number(ctc))) || !letter.includes(date(joining))) {
      toast.error(`The letter must mention ${rupees(Number(ctc))} and ${date(joining)}. Update it, or fill it in again.`);
      return;
    }
    if (await run(() => hireTeamService.saveOffer(data.application.id, { ctc: Number(ctc), joining, letter, approver }), "Sent for approval")) onClose();
  };

  return (
    <form onSubmit={submit} className={`${CARD} space-y-4`}>
      <h3 className="font-semibold">{latest ? `Version ${latest.version + 1}` : "New offer"}</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-medium">Annual CTC (₹)<input type="number" required min={1} step="1" value={ctc} onChange={(e) => setCtc(e.target.value)} className={FIELD} /></label>
        <label className="block text-sm font-medium">Joining date<input type="date" required value={joining} onChange={(e) => setJoining(e.target.value)} className={FIELD} /></label>
        <label className="block text-sm font-medium">Approver<select required value={approver} onChange={(e) => setApprover(e.target.value)} className={FIELD}>{approvers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      </div>
      <div>
        <div className="flex items-center justify-between"><label htmlFor="offer-letter" className="text-sm font-medium">Letter</label>
          <button type="button" disabled={!ready} onClick={() => setLetter(template(data, Number(ctc), joining))} className={QUIET}>{letter ? "Fill in again" : "Fill in from details"}</button></div>
        <textarea id="offer-letter" required minLength={20} maxLength={20000} rows={14} value={letter} onChange={(e) => setLetter(e.target.value)} className={AREA} />
        <p className="mt-1.5 text-xs text-zinc-500">A starting point, not legal advice. Add your company's own terms.</p>
      </div>
      <div className="flex justify-end gap-4"><button type="button" onClick={onClose} className={QUIET}>Cancel</button><button type="submit" className={PRIMARY}>Ask for approval</button></div>
    </form>
  );
};

export const OfferTab: React.FC<{ data: Candidate; team: Member[]; meId: string; canRecruit: boolean; run: Run }> = ({ data, team, meId, canRecruit, run }) => {
  const [editing, setEditing] = useState(false);
  const [latest] = data.offers;
  const closed = latest?.status === "accepted";

  const send = (o: Offer) => run(async () => {
    await hireTeamService.sendOffer(o.id);
    if (await hireTeamService.email("offer", o.id)) toast.success("Offer emailed to the candidate");
    else toast.info("The offer is live, but the email didn't go out. Copy the link and send it yourself.");
  });
  const sendBack = (o: Offer) => {
    const why = window.prompt("What should change?");
    if (why !== null) void run(() => hireTeamService.decideOffer(o.id, false, why), "Sent back");
  };

  return (
    <div className="space-y-4">
      {canRecruit && !closed && (editing ? <OfferForm data={data} team={team} latest={latest} run={run} onClose={() => setEditing(false)} />
        : <button type="button" onClick={() => setEditing(true)} className={latest ? SECONDARY : PRIMARY}>{latest ? "Write a new version" : "Write an offer"}</button>)}
      {!latest && !editing && <p className="text-sm text-zinc-600">No offer yet.</p>}
      {data.offers.map((o) => (
        <section key={o.id} className={CARD}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">Version {o.version}: {STATUS[o.status]}</h3>
              <p className="text-sm text-zinc-600">{rupees(o.annual_ctc)} a year, joining {date(o.joining_date)}. Approver: {o.approver}.</p>
              {o.comment && <p className="mt-1 text-sm text-amber-900">{o.approver}: {o.comment}</p>}
              {o.signed_name && o.answered_at && <p className="mt-1 text-sm text-[#0F6B38]">Signed by {o.signed_name}, {dayTime(o.answered_at)}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {o.status === "pending" && o.approver_id === meId && <><button type="button" onClick={() => sendBack(o)} className={QUIET}>Send back</button><button type="button" onClick={() => run(() => hireTeamService.decideOffer(o.id, true), "Offer approved")} className={PRIMARY}>Approve</button></>}
              {o.status === "approved" && canRecruit && <button type="button" onClick={() => send(o)} className={PRIMARY}>Send to candidate</button>}
              {o.token && <button type="button" onClick={() => copyText(offerLink(o.token!), "Offer link copied")} className={QUIET}>Copy link for candidate</button>}
            </div>
          </div>
          <details className="mt-3"><summary className="cursor-pointer text-sm font-medium text-zinc-600">Read the letter</summary><p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-zinc-50 p-4 text-sm leading-relaxed">{o.letter}</p></details>
        </section>
      ))}
    </div>
  );
};
