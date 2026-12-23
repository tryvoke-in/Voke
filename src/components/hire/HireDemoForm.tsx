import React, { useState } from "react";
import { CheckCircle2, Clock, Loader2, MessageSquare, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CONTAINER, SectionHeading, SectionPill } from "./shared";
import { SALES_EMAIL } from "./content";

const VOLUMES = ["Under 50", "50 to 200", "200 to 1,000", "More than 1,000"];

const EMPTY = { name: "", email: "", company: "", role: "", volume: VOLUMES[0], notes: "", website: "" };
type FormValues = typeof EMPTY;

const FIELD =
  "mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-base text-white placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/30 sm:text-sm";

const mailtoFor = (form: FormValues) =>
  `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(`Demo request: ${form.company}`)}&body=${encodeURIComponent(
    `Name: ${form.name}\nWork email: ${form.email}\nCompany: ${form.company}\nHiring for: ${form.role || "-"}\nCandidates a month: ${form.volume}\n\n${form.notes}`
  )}`;

export const HireDemoForm: React.FC = () => {
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const bind = (key: keyof FormValues) => ({
    id: `demo-${key}`,
    name: key,
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((current) => ({ ...current, [key]: event.target.value })),
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status === "sending") return;
    // Hidden field that only bots fill in.
    if (form.website) {
      setStatus("sent");
      return;
    }
    setStatus("sending");
    try {
      // No .select() here: visitors may add a request but not read any back.
      const { error } = await supabase.from("demo_requests" as any).insert({
        full_name: form.name.trim(),
        work_email: form.email.trim().toLowerCase(),
        company: form.company.trim(),
        hiring_role: form.role.trim() || null,
        candidate_volume: form.volume,
        notes: form.notes.trim() || null,
      } as any);
      if (error) throw error;
      setStatus("sent");
    } catch (error) {
      console.error("[Hire] Demo request was not saved:", error);
      setStatus("error");
    }
  };

  return (
    <section id="book" data-hire-theme="dark" className="relative scroll-mt-0 overflow-hidden bg-[#05070c] py-24 text-white sm:py-28">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_100%,rgba(15,107,56,0.45),transparent_70%)]" />
      <div className={`${CONTAINER} relative`}>
        <SectionPill dark>Book a demo</SectionPill>
        <SectionHeading dark strong="Hand us" soft="your first round." />

        <div className="mt-12 grid overflow-hidden rounded-2xl border border-white/[0.12] bg-[#101513] lg:grid-cols-[340px_1fr]">
          <div className="border-white/[0.12] p-6 max-lg:border-b sm:p-8 lg:border-r">
            <img src="/images/voke_logo_nav.png" alt="" width={44} height={44} className="h-10 w-auto object-contain" />
            <h3 className="mt-6 text-xl font-semibold">See Voke on your own role</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">Tell us what you're hiring for and we'll get in touch to set up a time.</p>
            <ul className="mt-7 space-y-4 text-sm text-zinc-200">
              <li className="flex gap-3"><Target className="h-5 w-5 shrink-0 text-emerald-400" /> We set up an interview for your role</li>
              <li className="flex gap-3"><MessageSquare className="h-5 w-5 shrink-0 text-emerald-400" /> You try it as a candidate would</li>
              <li className="flex gap-3"><Clock className="h-5 w-5 shrink-0 text-emerald-400" /> We go through the report together</li>
            </ul>
          </div>

          {status === "sent" ? (
            <div role="status" className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
              <CheckCircle2 className="h-12 w-12 text-emerald-400" />
              <p className="mt-5 font-serif text-4xl">Request received</p>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-300">Thanks. We'll reply to {form.email || "you"} to set up a time.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-5 p-6 sm:grid-cols-2 sm:p-8">
              <label className="text-sm font-medium text-zinc-200" htmlFor="demo-name">
                Your name
                <input {...bind("name")} required maxLength={120} autoComplete="name" className={`${FIELD} h-11`} />
              </label>
              <label className="text-sm font-medium text-zinc-200" htmlFor="demo-email">
                Work email
                <input {...bind("email")} type="email" required maxLength={200} autoComplete="email" placeholder="name@company.com" className={`${FIELD} h-11`} />
              </label>
              <label className="text-sm font-medium text-zinc-200" htmlFor="demo-company">
                Company
                <input {...bind("company")} required maxLength={160} autoComplete="organization" className={`${FIELD} h-11`} />
              </label>
              <label className="text-sm font-medium text-zinc-200" htmlFor="demo-role">
                Role you're hiring for <span className="font-normal text-zinc-400">(optional)</span>
                <input {...bind("role")} maxLength={160} placeholder="Backend Engineer" className={`${FIELD} h-11`} />
              </label>
              <label className="text-sm font-medium text-zinc-200 sm:col-span-2" htmlFor="demo-volume">
                Candidates a month
                <select {...bind("volume")} className={`${FIELD} h-11 [&>option]:bg-[#101513]`}>
                  {VOLUMES.map((volume) => <option key={volume}>{volume}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-zinc-200 sm:col-span-2" htmlFor="demo-notes">
                Anything else? <span className="font-normal text-zinc-400">(optional)</span>
                <textarea {...bind("notes")} rows={3} maxLength={2000} className={`${FIELD} resize-y py-3`} />
              </label>
              <input {...bind("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px" />

              {status === "error" && (
                <p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-100 sm:col-span-2">
                  Your request wasn't sent. Try again, or{" "}
                  <a href={mailtoFor(form)} className="font-semibold underline underline-offset-2">email it to us</a>. Your details are already filled in.
                </p>
              )}

              <button
                type="submit"
                disabled={status === "sending"}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0F6B38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#12803f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-70 sm:col-span-2"
              >
                {status === "sending" && <Loader2 className="h-4 w-4 animate-spin" />}
                {status === "sending" ? "Sending" : "Book a Demo"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
