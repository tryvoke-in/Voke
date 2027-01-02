import React, { useState } from "react";
import { CalendarPlus, Plus, Video, X } from "lucide-react";
import { toast } from "sonner";
import { FIELD } from "@/components/hire/dashboard/formStyles";
import { AREA, CARD, PRIMARY, QUIET, SECONDARY, copyText, dayTime, timeZone } from "@/components/hire/dashboard/ui";
import { ChipInput } from "@/components/hire/dashboard/ChipInput";
import { Candidate, Member, Round, VERDICTS, Verdict, hireTeamService, roleLabel } from "@/services/hireTeamService";

type Run = (fn: () => Promise<unknown>, done?: string) => Promise<boolean>;

/** Times to offer, in the recruiter's own time zone. */
const SlotPicker: React.FC<{ slots: string[]; onChange: (s: string[]) => void }> = ({ slots, onChange }) => (
  <fieldset>
    <legend className="text-sm font-medium">Times to offer <span className="font-normal text-zinc-500">({timeZone()} time)</span></legend>
    <div className="mt-1.5 flex flex-wrap gap-2">
      {slots.map((s, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          <input type="datetime-local" required aria-label={`Time ${i + 1}`} value={s} onChange={(e) => onChange(slots.map((x, n) => (n === i ? e.target.value : x)))} className="h-10 rounded-xl border border-zinc-300 bg-white px-2.5 text-sm" />
          {slots.length > 1 && <button type="button" aria-label={`Remove time ${i + 1}`} onClick={() => onChange(slots.filter((_, n) => n !== i))} className="p-1 text-zinc-500 hover:text-zinc-900"><X className="h-4 w-4" /></button>}
        </span>
      ))}
      {slots.length < 12 && <button type="button" onClick={() => onChange([...slots, ""])} className={SECONDARY}><Plus className="h-4 w-4" />Time</button>}
    </div>
  </fieldset>
);
const toIso = (slots: string[]) => slots.filter(Boolean).map((s) => new Date(s).toISOString());
const slotLink = (token: string) => `${window.location.origin}/interview-time/${token}`;

const inviteCandidate = async (round: string) => {
  if (await hireTeamService.email("round", round)) toast.success("The candidate has an email to pick a time");
  else toast.info("The email didn't go out. Copy the link and send it to the candidate yourself.");
};

const NewRound: React.FC<{ appId: string; team: Member[]; run: Run; onClose: () => void }> = ({ appId, team, run, onClose }) => {
  const [name, setName] = useState("Technical interview");
  const [duration, setDuration] = useState(45);
  const [link, setLink] = useState("");
  const [slots, setSlots] = useState([""]);
  const [panel, setPanel] = useState<string[]>([]);
  const [criteria, setCriteria] = useState(["Role skills", "Problem solving", "Communication"]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!panel.length) { toast.error("Choose at least one interviewer."); return; }
    if (!criteria.length || criteria.length > 8) { toast.error("Add between 1 and 8 skills to rate."); return; }
    if (await run(async () => {
      const id = await hireTeamService.addRound(appId, { name, duration, slots: toIso(slots), interviewers: panel, criteria, link: link.trim() });
      await inviteCandidate(id);
    })) onClose();
  };

  return (
    <form onSubmit={submit} className={`${CARD} space-y-4`}>
      <h3 className="font-semibold">New interview round</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <label className="block text-sm font-medium">Round name<input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} /></label>
        <label className="block text-sm font-medium">Minutes<input type="number" required min={10} max={240} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={FIELD} /></label>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Interviewers</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {team.map((m) => (
            <label key={m.id} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm has-[:checked]:border-[#0F6B38] has-[:checked]:bg-emerald-50">
              <input type="checkbox" className="accent-[#0F6B38]" checked={panel.includes(m.id)} onChange={(e) => setPanel((p) => (e.target.checked ? [...p, m.id] : p.filter((x) => x !== m.id)))} />
              {m.name}<span className="text-zinc-500">{m.joined ? roleLabel(m.role) : "Invited"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div><p className="text-sm font-medium">Skills everyone rates</p><ChipInput id="round-criteria" max={8} value={criteria} onChange={setCriteria} placeholder="Type a skill and press Enter" /></div>
      <SlotPicker slots={slots} onChange={setSlots} />
      <label className="block text-sm font-medium">Meeting link <span className="font-normal text-zinc-500">(Google Meet, Zoom or Teams)</span>
        <input type="url" pattern="https://.*" title="A link starting with https://" maxLength={500} placeholder="https://meet.google.com/…" value={link} onChange={(e) => setLink(e.target.value)} className={FIELD} />
      </label>
      <div className="flex justify-end gap-4"><button type="button" onClick={onClose} className={QUIET}>Cancel</button><button type="submit" className={PRIMARY}>Send times to candidate</button></div>
    </form>
  );
};

const Scorecard: React.FC<{ round: Round; run: Run }> = ({ round, run }) => {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [feedback, setFeedback] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verdict) { toast.error("Choose a verdict."); return; }
    void run(() => hireTeamService.scorecard(round.id, verdict, ratings, feedback), "Scorecard submitted");
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-xl bg-zinc-50 p-4">
      <div><h4 className="font-semibold">Your scorecard</h4><p className="text-sm text-zinc-600">You'll see what the others thought after you submit yours.</p></div>
      {round.criteria.map((c) => (
        <fieldset key={c} className="flex flex-wrap items-center justify-between gap-2">
          <legend className="float-left text-sm font-medium">{c}</legend>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-300 bg-white text-sm font-semibold has-[:checked]:border-[#0F6B38] has-[:checked]:bg-[#0F6B38] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500">
                <input type="radio" required name={`${round.id}-${c}`} aria-label={`${n} of 5`} checked={ratings[c] === n} onChange={() => setRatings({ ...ratings, [c]: n })} className="sr-only" />{n}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div role="group" aria-label="Verdict" className="flex flex-wrap gap-2">
        {VERDICTS.map((v) => <button key={v.value} type="button" aria-pressed={verdict === v.value} onClick={() => setVerdict(v.value)}
          className={`h-10 rounded-xl border px-4 text-sm font-semibold ${verdict === v.value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:bg-zinc-100"}`}>{v.label}</button>)}
      </div>
      <label className="block text-sm font-medium">What stood out<textarea required rows={3} maxLength={4000} value={feedback} onChange={(e) => setFeedback(e.target.value)} className={AREA} /></label>
      <button type="submit" className={PRIMARY}>Submit scorecard</button>
    </form>
  );
};

/** Every interviewer's ratings next to each other. */
const Results: React.FC<{ round: Round }> = ({ round }) => {
  const done = round.panel.filter((p) => p.submitted && !p.hidden);
  if (!done.length) return null;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-zinc-200 text-left"><th scope="col" className="py-2 pr-4 font-medium text-zinc-500">Skill</th>{done.map((p, i) => <th key={i} scope="col" className="min-w-36 px-3 py-2 font-semibold">{p.name}</th>)}</tr></thead>
        <tbody className="divide-y divide-zinc-100 align-top">
          <tr><th scope="row" className="py-2 pr-4 text-left font-medium">Verdict</th>{done.map((p, i) => { const v = VERDICTS.find((x) => x.value === p.verdict); return <td key={i} className="px-3 py-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${v?.style}`}>{v?.label}</span></td>; })}</tr>
          {round.criteria.map((c) => <tr key={c}><th scope="row" className="py-2 pr-4 text-left font-medium">{c}</th>{done.map((p, i) => <td key={i} className="px-3 py-2 tabular-nums">{p.ratings?.[c]} of 5</td>)}</tr>)}
          <tr><th scope="row" className="py-2 pr-4 text-left font-medium">What stood out</th>{done.map((p, i) => <td key={i} className="whitespace-pre-wrap break-words px-3 py-2 text-zinc-700">{p.feedback}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
};

const RoundCard: React.FC<{ round: Round; meId: string; canRecruit: boolean; run: Run }> = ({ round, meId, canRecruit, run }) => {
  const [moving, setMoving] = useState(false);
  const [slots, setSlots] = useState([""]);
  const mine = round.panel.find((p) => p.member_id === meId);
  const waiting = round.panel.filter((p) => !p.submitted).map((p) => p.name);
  const started = !!round.starts_at && new Date(round.starts_at).getTime() <= Date.now();

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{round.name}</h3>
          <p className="text-sm text-zinc-600">{round.starts_at ? `${dayTime(round.starts_at)}, ${round.duration_min} minutes` : `Waiting for the candidate to pick one of ${round.slots.length} ${round.slots.length === 1 ? "time" : "times"}`}</p>
          <p className="text-sm text-zinc-600">With {round.panel.map((p) => p.name).join(", ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {round.meeting_link && round.starts_at && <a href={round.meeting_link} target="_blank" rel="noreferrer" className={SECONDARY}><Video className="h-4 w-4" />Join</a>}
          {canRecruit && !round.starts_at && round.token && <button type="button" onClick={() => copyText(slotLink(round.token!), "Link copied")} className={QUIET}>Copy link for candidate</button>}
          {canRecruit && !started && <button type="button" onClick={() => setMoving((m) => !m)} className={QUIET}>{round.starts_at ? "Reschedule" : "Change times"}</button>}
          {canRecruit && !round.panel.some((p) => p.submitted) && <button type="button" onClick={() => window.confirm(`Cancel ${round.name}?`) && run(() => hireTeamService.cancelRound(round.id), "Interview cancelled. Let the candidate know.")} className="text-sm font-medium text-rose-700 hover:underline">Cancel</button>}
        </div>
      </div>
      {moving && (
        <form className="mt-4 space-y-3 rounded-xl bg-zinc-50 p-4" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(async () => { await hireTeamService.reschedule(round.id, toIso(slots)); await inviteCandidate(round.id); })) setMoving(false);
        }}>
          <SlotPicker slots={slots} onChange={setSlots} />
          <button type="submit" className={PRIMARY}>Send new times</button>
        </form>
      )}
      {started && waiting.length > 0 && <p className="mt-3 text-sm text-amber-900">Scorecards still to come from {waiting.join(", ")}.</p>}
      {mine && !mine.submitted && started && <Scorecard round={round} run={run} />}
      <Results round={round} />
    </section>
  );
};

export const InterviewsTab: React.FC<{ data: Candidate; team: Member[]; meId: string; canRecruit: boolean; run: Run }> = ({ data, team, meId, canRecruit, run }) => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-4">
      {canRecruit && (adding ? <NewRound appId={data.application.id} team={team} run={run} onClose={() => setAdding(false)} />
        : <button type="button" onClick={() => setAdding(true)} className={PRIMARY}><CalendarPlus className="h-4 w-4" />Set up an interview</button>)}
      {data.rounds.length === 0 && !adding && <p className="text-sm text-zinc-600">No interviews yet.</p>}
      {data.rounds.map((r) => <RoundCard key={r.id} round={r} meId={meId} canRecruit={canRecruit} run={run} />)}
    </div>
  );
};
