import { useState } from "react";
import { X } from "lucide-react";
import { splitEmails } from "@/services/interviewService";

const VALID = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/** Every added email sits in its own small box, so it is clear which ones were accepted. */
export default function EmailChips({ id, value, onChange, max = 5, who = "interviewer", optional = false }: {
  id?: string; value: string[]; onChange: (emails: string[]) => void; max?: number; who?: string; optional?: boolean;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const add = (raw: string) => {
    const typed = splitEmails(raw.toLowerCase());
    if (!typed.length) return setText("");
    const bad = typed.filter((e) => !VALID.test(e));
    const next = Array.from(new Set([...value, ...typed.filter((e) => VALID.test(e))]));
    const extra = next.slice(max);
    onChange(next.slice(0, max));
    setText([...bad, ...extra].join(", "));
    setError(bad.length ? `Not a valid email: ${bad.join(", ")}` : extra.length ? `You can add up to ${max} emails.` : "");
  };

  return (
    <div className="space-y-1">
      <div className="flex max-h-44 min-h-10 flex-wrap items-center gap-1.5 overflow-y-auto rounded-md border border-input bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring">
        {value.map((email) => (
          <span key={email} className="inline-flex max-w-full items-center gap-1 rounded-md border border-voke-500/50 bg-voke-500/10 py-0.5 pl-2 pr-1 text-xs font-medium">
            <span className="truncate">{email}</span>
            <button type="button" aria-label={`Remove ${email}`} className="rounded p-0.5 hover:bg-red-500/15 hover:text-red-600"
              onClick={() => { setError(""); onChange(value.filter((e) => e !== email)); }}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input id={id} aria-label={`Add ${who} email`} inputMode="email" autoComplete="off" required={!optional && !value.length} pattern="\s*" title="Fix or remove this email first"
          className="h-7 min-w-44 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
          placeholder={value.length ? "Add another email" : "Type an email and press Enter"} value={text}
          onChange={(e) => {
            setError("");
            if (/[,;\s]$/.test(e.target.value)) add(e.target.value);
            else setText(e.target.value);
          }}
          onPaste={(e) => {
            // A one-line box joins pasted lines together, so a copied list is read here first.
            const pasted = e.clipboardData.getData("text");
            if (splitEmails(pasted).length > 1) { e.preventDefault(); add(`${text} ${pasted}`); }
          }}
          onBlur={() => add(text)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) { e.preventDefault(); add(text); }
            if (e.key === "Backspace" && !text) onChange(value.slice(0, -1));
          }} />
      </div>
      <p role={error ? "alert" : undefined} className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>
        {error || `${value.length} of ${max} added. Press Enter after each email.`}
      </p>
    </div>
  );
}
