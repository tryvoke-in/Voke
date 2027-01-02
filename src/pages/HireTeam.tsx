import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FIELD } from "@/components/hire/dashboard/formStyles";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";
import { CARD, PRIMARY, QUIET, copyText } from "@/components/hire/dashboard/ui";
import { Member, ROLES, Role, hireTeamService, roleLabel } from "@/services/hireTeamService";

const inviteUrl = (m: Member) => `${window.location.origin}/hire/join/${m.invite_token}`;

const HireTeam: React.FC = () => {
  const { me, company, team, reload } = useHireAccount();
  const admin = me.role === "admin";
  const [form, setForm] = useState({ email: "", name: "", role: "recruiter" as Role });
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); await reload(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const id = await hireTeamService.invite(form.email, form.name, form.role);
      const sent = await hireTeamService.email("invite", id);
      if (sent) toast.success(`Invite sent to ${form.email}`);
      else toast.info("Invite created, but the email didn't go out. Copy the link below and send it yourself.");
      setForm({ email: "", name: "", role: form.role });
    });
  };

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-8 sm:px-8">
      <WorkspaceSEO title="Team" />
      <h1 className="font-serif text-4xl tracking-tight">Team</h1>
      <p className="mt-1 text-sm text-zinc-600">Everyone hiring at {company.name}. They share the same jobs and candidates.</p>

      {admin && (
        <form onSubmit={invite} className={`${CARD} mt-6`}>
          <h2 className="font-semibold">Invite a teammate</h2>
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
            <label className="block text-sm font-medium">Work email<input type="email" required maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={FIELD} /></label>
            <label className="block text-sm font-medium">Name<input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={FIELD} /></label>
            <label className="block text-sm font-medium">Role
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className={FIELD}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
            </label>
            <button type="submit" disabled={busy} className={`${PRIMARY} h-11`}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Invite</button>
          </div>
          <p className="mt-2 text-sm text-zinc-600">{roleLabel(form.role)}: {ROLES.find((r) => r.value === form.role)?.can.toLowerCase()}.</p>
        </form>
      )}

      <ul className="mt-6 divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
        {team.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
            <div className="min-w-0">
              <p className="font-semibold">{m.name}{m.id === me.id && <span className="font-normal text-zinc-500"> (you)</span>}{!m.joined && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">Invited</span>}</p>
              <p className="break-all text-sm text-zinc-600">{m.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {m.invite_token && <button type="button" onClick={() => copyText(inviteUrl(m), "Invite link copied")} className={QUIET}>Copy invite link</button>}
              {admin && m.id !== me.id ? (
                <>
                  <select aria-label={`Role for ${m.name}`} value={m.role} disabled={busy} className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm font-medium"
                    onChange={(e) => run(() => hireTeamService.setRole(m.id, e.target.value as Role))}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
                  <button type="button" disabled={busy} className="text-sm font-medium text-rose-700 hover:underline"
                    onClick={() => window.confirm(`Remove ${m.name} from the team? Their notes and scorecards stay.`) && run(() => hireTeamService.removeMember(m.id))}>Remove</button>
                </>
              ) : <span className="text-sm font-medium text-zinc-600">{roleLabel(m.role)}</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default HireTeam;
