import React, { useState } from "react";
import { Copy, ExternalLink, Linkedin, Loader2, Mail, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { HireJob, hireJobsService, publicJobUrl } from "@/services/hireJobsService";
import { fromJob, summary } from "./jobFormModel";

const SHARE = "inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold hover:bg-zinc-50 disabled:opacity-60";

const copy = async (text: string, done: string) => {
  try { await navigator.clipboard.writeText(text); toast.success(done); }
  catch { toast.error("Your browser blocked copying. Select the text and copy it instead."); }
};

/** The public link for an opening, and a post to share it with. */
export const SharePanel: React.FC<{ job: HireJob; busy: boolean; refCode: string; onPublish: () => void }> = ({ job, busy, refCode, onPublish }) => {
  const details = fromJob(job);
  const [post, setPost] = useState(`${job.company_name} is hiring: ${job.title}\n${summary(details)}`);
  const [drafting, setDrafting] = useState(false);

  if (!job.public_id) {
    return <p role="alert" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Job pages aren't set up yet. Apply the job_applications migration, then reload.</p>;
  }
  if (job.status !== "open") {
    return (
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center">
        <p className="font-semibold">{job.status === "closed" ? "This opening is closed" : "This opening is still a draft"}</p>
        <p className="mt-1 text-sm text-zinc-600">Candidates can only see and apply to open jobs.</p>
        <button type="button" onClick={onPublish} disabled={busy} className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#0F6B38] px-4 text-sm font-semibold text-white hover:bg-[#0B572D] disabled:opacity-60">
          {job.status === "closed" ? "Reopen it" : "Publish it"}
        </button>
      </div>
    );
  }

  const url = publicJobUrl(job.title, job.public_id);
  // The tag on each link is how the workspace knows where an applicant came from.
  const from = (source: string) => `${url}?src=${source}`;
  const full = (source: string) => `${post.trim()}\n\nApply: ${from(source)}`;

  const draft = async () => {
    setDrafting(true);
    try {
      setPost(await hireJobsService.draftPost([
        `Company: ${job.company_name}`, `Title: ${job.title}`, `Details: ${summary(details)}`,
        `Skills: ${details.skills.join(", ")}`, `Description: ${job.description}`,
      ].join("\n")));
    } catch (e: any) {
      toast.error(e.message || "We couldn't draft a post. Try again.");
    } finally {
      setDrafting(false);
    }
  };

  const open = (href: string) => window.open(href, "_blank", "noopener,noreferrer");

  return (
    <div className="mt-6 space-y-5">
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6">
        <p className="inline-flex items-center gap-2 text-sm font-medium text-[#0F6B38]"><span className="h-2 w-2 rounded-full bg-emerald-500" />Live, accepting applications</p>
        <h2 className="mt-2 text-base font-semibold">Your job page</h2>
        <p className="mt-0.5 text-sm text-zinc-600">Candidates apply here on any device, no account needed.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-64 break-all rounded-xl bg-zinc-50 px-3.5 py-2.5 text-sm">{url}</p>
          <button type="button" onClick={() => copy(url, "Link copied")} className={SHARE}><Copy className="h-4 w-4" />Copy</button>
          <button type="button" onClick={() => open(url)} className={SHARE}><ExternalLink className="h-4 w-4" />Open</button>
        </div>
        <h3 className="mt-5 text-sm font-semibold">Your referral link</h3>
        <p className="mt-0.5 text-sm text-zinc-600">People who apply through it show up as referred by you. Every teammate has their own.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-64 break-all rounded-xl bg-zinc-50 px-3.5 py-2.5 text-sm">{from(`ref-${refCode}`)}</p>
          <button type="button" onClick={() => copy(from(`ref-${refCode}`), "Referral link copied")} className={SHARE}><Copy className="h-4 w-4" />Copy</button>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="share-post" className="text-base font-semibold">Your post</label>
          <button type="button" onClick={draft} disabled={drafting} className={SHARE}>
            {drafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#0F6B38]" />}{drafting ? "Drafting" : "Draft with AI"}
          </button>
        </div>
        <textarea id="share-post" rows={8} maxLength={2000} value={post} onChange={(e) => setPost(e.target.value)} disabled={drafting}
          className="mt-3 block w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-[15px] leading-relaxed focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-60" />
        <p className="mt-1.5 text-xs text-zinc-500">The apply link is added at the end. LinkedIn doesn't accept text from other sites, so we copy the post for you to paste.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={SHARE} onClick={() => {
            void copy(full("linkedin"), "Post copied. Paste it into LinkedIn.");
            open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(from("linkedin"))}`);
          }}><Linkedin className="h-4 w-4" />LinkedIn</button>
          <button type="button" className={SHARE} onClick={() => open(`https://wa.me/?text=${encodeURIComponent(full("whatsapp"))}`)}><MessageCircle className="h-4 w-4" />WhatsApp</button>
          <a className={SHARE} href={`mailto:?subject=${encodeURIComponent(`${job.title} at ${job.company_name}`)}&body=${encodeURIComponent(full("email"))}`}><Mail className="h-4 w-4" />Email</a>
          <button type="button" className={SHARE} onClick={() => copy(full("post"), "Post copied")}><Copy className="h-4 w-4" />Copy post</button>
        </div>
      </section>
    </div>
  );
};
