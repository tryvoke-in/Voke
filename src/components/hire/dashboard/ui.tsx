/** Small shared pieces for the company pages. */
import React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export const PRIMARY = "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0F6B38] px-4 text-sm font-semibold text-white hover:bg-[#0B572D] disabled:opacity-60";
export const SECONDARY = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold hover:bg-zinc-50 disabled:opacity-60";
export const QUIET = "text-sm font-medium text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline disabled:opacity-60";
export const AREA = "mt-1.5 block w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-[15px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-[#0F6B38] focus:outline-none focus:ring-2 focus:ring-emerald-500/30";
export const CARD = "rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6";

export const Spinner: React.FC = () => <div role="status" aria-label="Loading" className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>;
export const ErrorNote: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{children}</p>;

/** Page frame for candidates and invited colleagues, who have no sidebar. */
export const PublicShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex min-h-screen flex-col bg-[#f8faf9] font-sans text-zinc-900 antialiased">
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12">{children}</main>
    <footer className="border-t border-zinc-200 px-5 py-5 text-center text-sm text-zinc-500">Hiring with <a href="/hire" className="font-semibold text-zinc-800 hover:underline">Voke</a></footer>
  </div>
);

export const copyText = async (text: string, done: string) => {
  try { await navigator.clipboard.writeText(text); toast.success(done); }
  catch { toast.error("Your browser blocked copying. Select the text and copy it instead."); }
};

export const dayTime = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const rupees = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ");
