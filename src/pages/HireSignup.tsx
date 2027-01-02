import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SEO } from "@/components/SEO";

const FIELD =
  "mt-1.5 block h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30";

const POINTS = [
  "Set up an interview for each role you hire for",
  "Candidates interview by voice, video and code",
  "Your team sees a scored report and decides",
];

type Mode = "signup" | "signin";

const HireSignup: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Invited colleagues come back to their invite. Only that page: never send people to an address from the link.
  const invite = /^[0-9a-f-]{36}$/.exec(params.get("invite") ?? "")?.[0];
  const next = invite ? `/hire/join/${invite}` : "/hire/workspace";
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signin" ? "signin" : "signup");
  const [form, setForm] = useState({ name: "", company: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const [signedInAs, setSignedInAs] = useState<string | null>(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedInAs(data.session?.user.email ?? null));
  }, []);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (form.password.length < 8) { setError("Use a password of at least 8 characters."); return; }
    setBusy(true);
    setError(null);
    const email = form.email.trim().toLowerCase();
    try {
      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password: form.password,
          options: {
            emailRedirectTo: `${window.location.origin}${next}`,
            data: { account_type: "company", full_name: form.name.trim(), ...(invite ? {} : { company_name: form.company.trim() }) },
          },
        });
        if (err) throw err;
        // Supabase hides whether an email exists: an existing address comes back as a user with no identities.
        if (data.user && data.user.identities?.length === 0) {
          setMode("signin");
          setError("This email already has an account. Sign in instead.");
          return;
        }
        if (!data.session) { setConfirmEmail(email); return; }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password: form.password });
        if (err) throw err;
      }
      navigate(next, { replace: true });
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${next}` },
    });
    if (err) setError(err.message);
  };

  const heading = mode === "signup" ? (invite ? "Create your account to join the team" : "Create your company account") : "Sign in to Voke for Companies";

  return (
    <div className="min-h-screen bg-[#f8faf9] font-sans text-zinc-900 antialiased">
      <SEO title="Sign up | Voke for Companies" description="Create a Voke account for your hiring team." robots="noindex, nofollow" />
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <aside className="relative hidden overflow-hidden bg-[linear-gradient(160deg,#02241a_0%,#053b2a_45%,#0b5a3a_100%)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_45%_at_80%_70%,rgba(52,168,103,0.55),transparent_70%)]" />
          <Link to="/hire" className="relative inline-flex items-center gap-2.5">
            <img src="/images/voke_logo_nav.png" alt="" width={30} height={30} className="-mx-1 h-9 w-auto object-contain" />
            <span className="text-lg font-extrabold tracking-tight">Voke</span>
            <span className="rounded-md bg-white/[0.12] px-1.5 py-0.5 text-[11px] font-semibold text-emerald-100">for Companies</span>
          </Link>
          <div className="relative">
            <h2 className="font-serif text-5xl leading-[1.02] tracking-tight">
              The first interview,
              <br />
              <span className="italic text-emerald-200">done for you.</span>
            </h2>
            <ul className="mt-8 space-y-4 text-[15px] text-emerald-50/90">
              {POINTS.map((point) => (
                <li key={point} className="flex gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />{point}</li>
              ))}
            </ul>
          </div>
          <p className="relative text-xs text-emerald-100/70">People make every hiring decision. Voke does the interviewing work.</p>
        </aside>

        <main className="flex flex-col px-5 py-8 sm:px-10">
          <Link to="/hire" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900">
            <ArrowLeft className="h-4 w-4" />Back to Voke for Companies
          </Link>

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
            {confirmEmail ? (
              <div role="status" className="text-center">
                <MailCheck className="mx-auto h-12 w-12 text-[#0F6B38]" />
                <h1 className="mt-5 font-serif text-4xl tracking-tight">Check your email</h1>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600">
                  We sent a confirmation link to <b className="text-zinc-900">{confirmEmail}</b>. Open it to finish creating your account.
                </p>
              </div>
            ) : (
              <>
                <h1 className="font-serif text-4xl tracking-tight">{heading}</h1>
                <p className="mt-2 text-sm text-zinc-600">
                  {mode === "signup" ? "For hiring teams. It takes a minute." : "Welcome back."}
                </p>

                {signedInAs && (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
                    You're signed in as <b>{signedInAs}</b>.{" "}
                    <Link to={next} className="font-semibold text-[#0F6B38] underline underline-offset-2">Continue to your workspace</Link>
                  </div>
                )}

                <button
                  type="button"
                  onClick={google}
                  className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-300 bg-white text-[15px] font-semibold transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.27c0-.82-.07-1.6-.21-2.36H12v4.46h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.72Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3a7.2 7.2 0 0 1-10.72-3.78H1.34v3.1A12 12 0 0 0 12 24Z" />
                    <path fill="#FBBC05" d="M5.35 14.31a7.2 7.2 0 0 1 0-4.62v-3.1H1.34a12 12 0 0 0 0 10.82l4.01-3.1Z" />
                    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.43-3.43A11.96 11.96 0 0 0 1.34 6.59l4.01 3.1A7.15 7.15 0 0 1 12 4.75Z" />
                  </svg>
                  Continue with Google
                </button>
                <div className="my-5 flex items-center gap-3 text-xs text-zinc-500"><span className="h-px flex-1 bg-zinc-200" />or with email<span className="h-px flex-1 bg-zinc-200" /></div>

                <form onSubmit={submit} className="space-y-4" noValidate={false}>
                  {mode === "signup" && (
                    <>
                      <label className="block text-sm font-medium" htmlFor="su-name">Your name
                        <input id="su-name" required maxLength={120} autoComplete="name" value={form.name} onChange={set("name")} className={FIELD} />
                      </label>
                      {!invite && <label className="block text-sm font-medium" htmlFor="su-company">Company
                        <input id="su-company" required maxLength={160} autoComplete="organization" value={form.company} onChange={set("company")} className={FIELD} />
                      </label>}
                    </>
                  )}
                  <label className="block text-sm font-medium" htmlFor="su-email">Work email
                    <input id="su-email" type="email" required maxLength={200} autoComplete="email" placeholder="name@company.com" value={form.email} onChange={set("email")} className={FIELD} />
                  </label>
                  <label className="block text-sm font-medium" htmlFor="su-password">Password
                    <span className="relative block">
                      <input id="su-password" type={showPassword ? "text" : "password"} required minLength={8} maxLength={72}
                        autoComplete={mode === "signup" ? "new-password" : "current-password"} value={form.password} onChange={set("password")} className={`${FIELD} pr-11`} />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 mt-[3px] -translate-y-1/2 text-zinc-500 hover:text-zinc-800">
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </span>
                  </label>

                  {error && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}

                  <button type="submit" disabled={busy}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F6B38] text-[15px] font-semibold text-white transition-colors hover:bg-[#0B572D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 disabled:opacity-70">
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {mode === "signup" ? "Create account" : "Sign in"}
                  </button>
                </form>

                <p className="mt-6 text-center text-sm text-zinc-600">
                  {mode === "signup" ? "Already have an account?" : "New to Voke for Companies?"}{" "}
                  <button type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(null); }}
                    className="font-semibold text-[#0F6B38] underline-offset-2 hover:underline">
                    {mode === "signup" ? "Sign in" : "Create an account"}
                  </button>
                </p>
                {mode === "signup" && (
                  <p className="mt-4 text-center text-xs leading-relaxed text-zinc-500">
                    By creating an account you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
                  </p>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default HireSignup;
