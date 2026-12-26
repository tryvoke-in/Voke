import React, { useRef, useState } from "react";
import { Loader2, Paperclip, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { extractResumeText } from "@/utils/pdfParser";

interface Props {
  initialValue?: string;
  busy?: boolean;
  onCreate: (prompt: string) => void;
  onManual: () => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** "Let's create your opening": describe the role, paste a job description or attach one, and let AI draft it. */
export const OpeningComposer: React.FC<Props> = ({ initialValue = "", busy, onCreate, onManual }) => {
  const [text, setText] = useState(initialValue);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const attach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) { toast.error("That file is over 5 MB. Paste the text instead."); return; }
    setReading(true);
    try {
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const isText = file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name);
      if (!isPdf && !isText) { toast.error("Attach a PDF or a text file. For Word files, paste the text."); return; }
      const content = isPdf ? await extractResumeText(file) : await file.text();
      if (content.trim().length < 8) { toast.error("We couldn't find any text in that file."); return; }
      setText(content.trim().slice(0, 12000));
    } catch (err: any) {
      toast.error(err?.message || "Could not read that file.");
    } finally {
      setReading(false);
    }
  };

  const ready = text.trim().length >= 8 && !busy && !reading;

  return (
    <div>
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm focus-within:border-[#0F6B38] focus-within:ring-2 focus-within:ring-emerald-500/20">
        <label htmlFor="opening-text" className="sr-only">Job description or a line about the role</label>
        <textarea
          id="opening-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={12000}
          rows={7}
          placeholder="Paste the job description here, or write a line like: Backend engineer, 3+ years Node.js and Postgres, Bengaluru hybrid"
          className="block w-full resize-none rounded-t-2xl bg-transparent px-5 pt-4 text-[15px] leading-relaxed placeholder:text-zinc-400 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-3 border-t border-zinc-100 px-3 py-2.5">
          <input ref={fileRef} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" onChange={attach} className="sr-only" tabIndex={-1} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={reading || busy}
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-60">
            {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            {reading ? "Reading file" : "Attach PDF or text file"}
          </button>
          <button type="button" onClick={() => onCreate(text.trim())} disabled={!ready}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F6B38] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B572D] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {busy ? "Drafting" : "Create with AI"}
          </button>
        </div>
      </div>
      <p className="mt-4 text-center text-sm text-zinc-600">
        Rather start from scratch?{" "}
        <button type="button" onClick={onManual} className="font-semibold text-zinc-900 underline-offset-2 hover:underline">Fill in the form yourself</button>
      </p>
    </div>
  );
};
