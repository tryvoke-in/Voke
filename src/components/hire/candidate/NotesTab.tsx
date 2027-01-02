import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { Candidate, Member, hireTeamService } from "@/services/hireTeamService";
import { AREA, CARD, PRIMARY, QUIET, dayTime } from "@/components/hire/dashboard/ui";

/** Team notes. Typing @ offers teammates; anyone mentioned sees it on their home page. */
export const NotesTab: React.FC<{ data: Candidate; team: Member[]; reload: () => Promise<void> }> = ({ data, team, reload }) => {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const typed = /(?:^|\s)@([^@\n]{0,30})$/.exec(body)?.[1];
  const matches = typed === undefined ? [] : team.filter((m) => m.joined && m.name.toLowerCase().startsWith(typed.toLowerCase()) && m.name !== typed.trim()).slice(0, 6);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); await reload(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await hireTeamService.addNote(data.application.id, body, team.filter((m) => body.includes(`@${m.name}`)).map((m) => m.id));
      setBody("");
    });
  };

  return (
    <div className="space-y-4">
      <form onSubmit={add} className={CARD}>
        <label className="block text-sm font-medium">Add a note for the team
          <textarea ref={box} required rows={3} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type @ to mention a teammate" className={AREA} />
        </label>
        {matches.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2" aria-label="Mention">
            {matches.map((m) => <button key={m.id} type="button" className="rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-medium text-[#0F6B38] hover:bg-emerald-100"
              onClick={() => { setBody(`${body.slice(0, body.length - typed!.length)}${m.name} `); box.current?.focus(); }}>@{m.name}</button>)}
          </div>
        )}
        <button type="submit" disabled={busy || !body.trim()} className={`${PRIMARY} mt-3`}>Add note</button>
      </form>
      {data.notes.length === 0 ? <p className="text-sm text-zinc-600">No notes yet. Only your team can see them.</p> : (
        <ul className="space-y-3">
          {[...data.notes].reverse().map((n) => (
            <li key={n.id} className={CARD}>
              <p className="flex justify-between gap-3 text-sm"><span><b>{n.author}</b> <span className="text-zinc-500">{dayTime(n.created_at)}</span></span>
                {n.mine && <button type="button" disabled={busy} className={QUIET} onClick={() => run(() => hireTeamService.deleteNote(n.id))}>Delete</button>}</p>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
