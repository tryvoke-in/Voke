import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SEO } from "@/components/SEO";
import { CARD, ErrorNote, PRIMARY, PublicShell, QUIET, Spinner } from "@/components/hire/dashboard/ui";
import { Role, hireTeamService, roleLabel } from "@/services/hireTeamService";

/** Where an invite link lands. Joining needs an account with the invited email. */
const HireJoin: React.FC = () => {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<{ company: string; email: string; role: Role } | null | undefined>(undefined);
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    hireTeamService.inviteInfo(token).then(setInvite).catch((e: Error) => { setError(e.message); setInvite(null); });
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email?.toLowerCase() ?? null));
  }, [token]);

  const join = async () => {
    setBusy(true);
    try { await hireTeamService.join(token); toast.success(`Welcome to ${invite?.company}`); navigate("/hire/workspace/home", { replace: true }); }
    catch (e: any) { setError(e.message); setBusy(false); }
  };

  return (
    <PublicShell>
      <SEO title="Join your team | Voke for Companies" description="Accept an invite to a hiring team on Voke." robots="noindex, nofollow" />
      {invite === undefined ? <Spinner /> : invite === null ? (
        <div className="text-center"><h1 className="font-serif text-3xl tracking-tight">This invite isn't active</h1><p className="mt-2 text-sm text-zinc-600">{error ?? "It has been used or withdrawn. Ask your team for a new one."}</p>
          <Link to="/hire/workspace" className={`${QUIET} mt-4 inline-block`}>Go to your workspace</Link></div>
      ) : (
        <div className={`${CARD} text-center`}>
          <h1 className="font-serif text-4xl tracking-tight">Join {invite.company}</h1>
          <p className="mt-2 text-sm text-zinc-600">You're invited as {roleLabel(invite.role).toLowerCase()}, using <b className="text-zinc-900">{invite.email}</b>.</p>
          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
          {email === invite.email ? <button type="button" onClick={join} disabled={busy} className={`${PRIMARY} mt-6`}>Join the team</button> : (
            <div className="mt-6 space-y-3">
              {email && <p className="text-sm text-amber-900">You're signed in as {email}. <button type="button" className="font-semibold underline" onClick={async () => { await supabase.auth.signOut(); setEmail(null); }}>Sign out</button> to use the invited email.</p>}
              {!email && <div className="flex flex-wrap justify-center gap-3"><Link to={`/hire/signup?invite=${token}`} className={PRIMARY}>Create an account</Link><Link to={`/hire/signup?mode=signin&invite=${token}`} className={`${QUIET} self-center`}>I have an account</Link></div>}
            </div>
          )}
        </div>
      )}
    </PublicShell>
  );
};

export default HireJoin;
